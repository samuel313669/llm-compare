import * as THREE from 'three';
import { PALETTE, clamp, smoothstep, snap } from './palette.js';
import { VoxelBatcher, MAT } from './voxelEngine.js';
import { createWaterMaterial } from './materials.js';

/**
 * Closed-loop Lazy River path (encircling the entire Middle Row):
 * South: z = +59 (between Front Row & Middle Row)
 * East:  x = +131 (outside Surf & Water Coaster splashdown)
 * North: z = -42 (between Middle Row & Slide Mountain; passes under Crystal Tunnel & Waterfall Curtain!)
 * West:  x = -131 (outside Activity Pool & Onsen)
 */
export function createLazyRiverCurve() {
  const pts = [
    new THREE.Vector3(-96, -0.2, 59),
    new THREE.Vector3(0, -0.2, 59),
    new THREE.Vector3(96, -0.2, 59),
    new THREE.Vector3(124, -0.2, 52),
    new THREE.Vector3(131, -0.2, 30),
    new THREE.Vector3(131, -0.2, 5),
    new THREE.Vector3(131, -0.2, -22),
    new THREE.Vector3(122, -0.2, -39),
    new THREE.Vector3(92, -0.2, -42),
    new THREE.Vector3(36, -0.2, -42),
    new THREE.Vector3(-4, -0.2, -42),
    new THREE.Vector3(-44, -0.2, -42), // Under Crystal Mountain Tunnel!
    new THREE.Vector3(-95, -0.2, -42),
    new THREE.Vector3(-124, -0.2, -34),
    new THREE.Vector3(-131, -0.2, -12),
    new THREE.Vector3(-131, -0.2, 16),
    new THREE.Vector3(-131, -0.2, 42),
    new THREE.Vector3(-122, -0.2, 56),
  ];
  return new THREE.CatmullRomCurve3(pts, true, 'centripetal', 0.35);
}

export const LAZY_RIVER_CURVE = createLazyRiverCurve();
export const LAZY_RIVER_HALF_W = 5.0; // 10m wide channel!

/**
 * Analytical Slide Mountain terrain elevation query (used by mountain mesher, trees, rocks, and camera collision).
 * Slide Mountain sits in the Back Row (z in [-114, -64], x in [-152, +152]):
 * - Central Peak Plateau at (0, -86): 15.0m (for 45m Clear Sky Tower!)
 * - West Wing Plateau at (-92, -88): 10.0m (for Extreme Slide Tower)
 * - East Wing Plateau at (+92, -88): 8.0m (for Family Slide Tower)
 * - Stepped in 3 clear architectural terraces + organic rock/grass tiers!
 */
export function getMountainHeight(x, z) {
  if (z > -54 || z < -118 || Math.abs(x) > 158) return 0;

  // 3 overlapping terraced Gaussian-like mountain lobes
  const dCenter = Math.hypot((x - 0) / 56, (z - (-88)) / 27);
  const dWest = Math.hypot((x - (-92)) / 54, (z - (-88)) / 26);
  const dEast = Math.hypot((x - 92) / 54, (z - (-86)) / 26);
  // Connecting ridges
  const dBridgeW = Math.hypot((x - (-46)) / 36, (z - (-90)) / 22);
  const dBridgeE = Math.hypot((x - 46) / 36, (z - (-90)) / 22);

  let h = 0;
  h = Math.max(h, 15.5 * Math.pow(clamp(1 - dCenter, 0, 1), 0.72));
  h = Math.max(h, 10.5 * Math.pow(clamp(1 - dWest, 0, 1), 0.72));
  h = Math.max(h, 8.5 * Math.pow(clamp(1 - dEast, 0, 1), 0.72));
  h = Math.max(h, 11.0 * Math.pow(clamp(1 - dBridgeW, 0, 1), 0.85));
  h = Math.max(h, 10.0 * Math.pow(clamp(1 - dBridgeE, 0, 1), 0.85));

  // Crisp flat summits for the 3 towers
  if (Math.hypot(x - 0, z - (-84)) < 14) h = Math.max(h, 15.0);
  if (Math.hypot(x - (-92), z - (-86)) < 11) h = Math.max(h, 10.0);
  if (Math.hypot(x - 92, z - (-86)) < 11) h = Math.max(h, 8.0);

  // Waterfall cliff terrace jutting out near (24, -52) & (0, -56)
  const dFall = Math.hypot((x - 24) / 14, (z - (-56)) / 10);
  if (dFall < 1.0) h = Math.max(h, 7.5 * (1 - dFall * 0.4));

  // Keep splashdown basins at z in [-66, -48] mostly clear at ground level!
  const clearSplash = smoothstep(-66, -58, z);
  // Except where the waterfall cliff & tunnel rock spur intentionally extend forward!
  const isTunnelSpur = (x > -62 && x < -26 && z > -70 && z < -32);
  const isWaterfallSpur = (x > 14 && x < 34 && z > -70 && z < -45);
  if (!isTunnelSpur && !isWaterfallSpur) {
    h *= (1.0 - clearSplash * 0.92);
  }

  // Quantize subtly into dramatic stepped rock terraces (0.5m steps, flat plateaus)
  return Math.max(0, Math.round(h * 2) * 0.5);
}

/**
 * General ground height helper across entire 340x240 park (for placement & camera clearance).
 */
export function getParkGroundHeight(x, z) {
  if (z < -52) {
    const mh = getMountainHeight(x, z);
    if (mh > 0.2) return mh;
  }
  // Mountain Tunnel rock overpass over north-west Lazy River
  if (x >= -60 && x <= -28 && z >= -52 && z <= -34) {
    return 5.5;
  }
  // Entrance Plaza (elevated front-center)
  if (x >= -46 && x <= 46 && z >= 68 && z <= 116) return 2.5;
  // Dining Street (front-right)
  if (x >= 54 && x <= 148 && z >= 66 && z <= 112) return 2.0;
  // Kids Water Castle (front-left)
  if (x >= -148 && x <= -54 && z >= 66 && z <= 112) return 1.0;
  // Beach slope
  if (x >= -54 && x <= 54 && z >= 26 && z <= 50) {
    return lerpSimple(0.0, 0.75, clamp((z - 26) / 24, 0, 1));
  }
  return 0.0;
}

function lerpSimple(a, b, t) {
  return a + (b - a) * t;
}

/**
 * Analytical Super Wave Pool water height at world (x, z) — synced 1:1 with the Water Shader!
 * Returns { height, slopeZ, crest } for physically natural floating tube bobbing & tilt.
 */
export function sampleWavePoolSurface(x, z, time, waveActive, waveOriginTime) {
  let h = Math.sin(x * 0.22 + time * 1.9) * 0.045 + Math.cos(z * 0.28 - time * 1.6) * 0.04;
  let slopeZ = -Math.sin(z * 0.28 - time * 1.6) * 0.04 * 0.28;
  let crest = 0;

  if (waveActive > 0.001) {
    const distFromWall = z - (-22.0);
    const speed = 6.2;
    const shoaling = smoothstep(0.0, 14.0, distFromWall) * (1.0 - smoothstep(42.0, 49.0, distFromWall));
    for (let k = 0; k < 5; k++) {
      const launchT = k * 2.05;
      const waveAge = waveOriginTime - launchT;
      if (waveAge > -0.6 && waveAge < 11.0) {
        const frontZ = -22.0 + waveAge * speed;
        const dz = z - frontZ;
        const amp = (0.36 + k * 0.10) * waveActive * (0.45 + 0.65 * shoaling);
        const width = lerpSimple(3.4, 2.1, smoothstep(10.0, 40.0, distFromWall));
        const env = Math.exp(-(dz * dz) / (width * width));
        const wh = amp * env;
        h += wh;
        slopeZ += wh * (-2 * dz / (width * width));
        crest = Math.max(crest, env * smoothstep(0.20, 0.58, amp));
      }
    }
  }
  return { y: -0.15 + h, slopeZ, crest };
}

/**
 * Half-width of the fan-shaped Super Wave Pool at any z in [-22, +26].
 * Narrower at deep wave-maker wall (z = -22, halfW = 22m), wide at beach shore (z = +26, halfW = 48m).
 */
export function wavePoolHalfWidth(z) {
  const t = clamp((z - (-22)) / 48, 0, 1);
  return 22 + 26 * Math.pow(t, 0.92);
}

/**
 * Builds the entire park terrain, pools, beach, Lazy River channel & 5 bridges,
 * Onsen terraces, Surf Simulator ramp, Splashdown pools, and Slide Mountain!
 */
export function buildTerrainAndPools(scene, voxelMat) {
  const group = new THREE.Group();
  group.name = 'TerrainAndPools';
  scene.add(group);

  const batch = new VoxelBatcher(0.25);

  // =========================================================================
  // 1. PARK COASTAL FOUNDATION, SEAWALL & OUTER PERIMETER (340m x 240m)
  // =========================================================================
  // Deep sub-foundation apron strictly BELOW every pool floor (-4.5..-2.75) so no rock blocks pool basins!
  batch.addBox(-170, -4.5, -120, 170, -2.75, 120, PALETTE.rockMid, { mat: MAT.ROCK, voxelSize: 1.0, skipBottom: true });
  // Crisp coastal seawall retaining walls along all 4 outer sides down into the bay
  batch.addBox(-170.5, -2.75, -120.5, 170.5, 0.25, -119.0, PALETTE.whiteWarm, { mat: MAT.TILE, voxelSize: 0.5 });
  batch.addBox(169.0, -2.75, -120.5, 170.5, 0.25, 120.5, PALETTE.whiteWarm, { mat: MAT.TILE, voxelSize: 0.5 });
  batch.addBox(-170.5, -2.75, -120.5, -169.0, 0.25, 120.5, PALETTE.whiteWarm, { mat: MAT.TILE, voxelSize: 0.5 });
  batch.addBox(-170.5, -2.75, 119.0, -24, 0.25, 120.5, PALETTE.whiteWarm, { mat: MAT.TILE, voxelSize: 0.5 });
  batch.addBox(24, -2.75, 119.0, 170.5, 0.25, 120.5, PALETTE.whiteWarm, { mat: MAT.TILE, voxelSize: 0.5 });

  // Outer lush green park lawn border around the entire 340x240 footprint
  batch.addBox(-169, -1.5, -119, 169, 0.0, -47, PALETTE.grassBright, { mat: MAT.FOLIAGE, voxelSize: 0.5, skipBottom: true });
  batch.addBox(-169, -1.5, -47, -137, 0.0, 119, PALETTE.grassBright, { mat: MAT.FOLIAGE, voxelSize: 0.5, skipBottom: true });
  batch.addBox(137, -1.5, -47, 169, 0.0, 119, PALETTE.grassBright, { mat: MAT.FOLIAGE, voxelSize: 0.5, skipBottom: true });
  batch.addBox(-137, -1.5, 64, 137, 0.0, 119, PALETTE.grassMid, { mat: MAT.FOLIAGE, voxelSize: 0.5, skipBottom: true });
  // Crisp outer tiled walkways bordering the 4 outer flanks of Lazy River
  batch.addBox(-145, -1.0, 64, 145, 0.125, 68, PALETTE.plazaTileLight, { mat: MAT.TILE, voxelSize: 0.5, skipBottom: true });
  batch.addBox(-145, -1.0, -52, 145, 0.125, -47, PALETTE.plazaTileLight, { mat: MAT.TILE, voxelSize: 0.5, skipBottom: true });
  batch.addBox(-143, -1.0, -47, -137, 0.125, 64, PALETTE.plazaTileLight, { mat: MAT.TILE, voxelSize: 0.5, skipBottom: true });
  batch.addBox(137, -1.0, -47, 143, 0.125, 64, PALETTE.plazaTileLight, { mat: MAT.TILE, voxelSize: 0.5, skipBottom: true });

  // Low white voxel perimeter fence posts & horizontal rails (leaving entrance gap x = -22..+22)
  const addFenceRun = (x0, z0, x1, z1) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const posts = Math.max(2, Math.floor(len / 4));
    for (let i = 0; i <= posts; i++) {
      const t = i / posts;
      const px = x0 + (x1 - x0) * t;
      const pz = z0 + (z1 - z0) * t;
      batch.addBox(px - 0.125, 0.25, pz - 0.125, px + 0.125, 1.5, pz + 0.125, PALETTE.whitePure, { mat: MAT.PAINT, voxelSize: 0.25 });
    }
    if (Math.abs(x1 - x0) > Math.abs(z1 - z0)) {
      batch.addBox(Math.min(x0, x1), 1.125, z0 - 0.125, Math.max(x0, x1), 1.375, z0 + 0.125, PALETTE.whitePure, { mat: MAT.PAINT, voxelSize: 0.25 });
      batch.addBox(Math.min(x0, x1), 0.625, z0 - 0.125, Math.max(x0, x1), 0.875, z0 + 0.125, PALETTE.skyPale, { mat: MAT.PAINT, voxelSize: 0.25 });
    } else {
      batch.addBox(x0 - 0.125, 1.125, Math.min(z0, z1), x0 + 0.125, 1.375, Math.max(z0, z1), PALETTE.whitePure, { mat: MAT.PAINT, voxelSize: 0.25 });
      batch.addBox(x0 - 0.125, 0.625, Math.min(z0, z1), x0 + 0.125, 0.875, Math.max(z0, z1), PALETTE.skyPale, { mat: MAT.PAINT, voxelSize: 0.25 });
    }
  };
  addFenceRun(-169, -119, 169, -119);
  addFenceRun(169, -119, 169, 119);
  addFenceRun(-169, -119, -169, 119);
  addFenceRun(-169, 119, -24, 119);
  addFenceRun(24, 119, 169, 119);

  // =========================================================================
  // 2. MIDDLE ROW DECKS, WALKWAYS & RING PROMENADE (y = 0.0)
  // =========================================================================
  // Outer corner lawn pockets strictly outside Lazy River curves!
  batch.addBox(-143, -1.5, -52, -135, 0.0, -44, PALETTE.grassBright, { mat: MAT.FOLIAGE, voxelSize: 0.5, skipBottom: true });
  batch.addBox(135, -1.5, -52, 143, 0.0, -44, PALETTE.grassBright, { mat: MAT.FOLIAGE, voxelSize: 0.5, skipBottom: true });
  batch.addBox(-143, -1.5, 58, -135, 0.0, 68, PALETTE.grassBright, { mat: MAT.FOLIAGE, voxelSize: 0.5, skipBottom: true });
  batch.addBox(135, -1.5, 58, 143, 0.0, 68, PALETTE.grassBright, { mat: MAT.FOLIAGE, voxelSize: 0.5, skipBottom: true });

  // Inner Middle-Row Island Decks (inside Lazy River, framing pools cleanly!)
  // Left deck framing Activity Pool & Onsen (x = -125..-56)
  batch.addBox(-125, -0.25, -36, -114, 0.0, 53, PALETTE.plazaTileLight, { mat: MAT.TILE, voxelSize: 0.25, skipBottom: true });
  batch.addBox(-68, -0.25, -36, -54, 0.0, 53, PALETTE.plazaTileLight, { mat: MAT.TILE, voxelSize: 0.25, skipBottom: true });
  batch.addBox(-114, -0.25, 40, -68, 0.0, 53, PALETTE.plazaTileLight, { mat: MAT.TILE, voxelSize: 0.25, skipBottom: true });
  batch.addBox(-114, -0.25, -4, -68, 0.0, 4, PALETTE.plazaTileLight, { mat: MAT.TILE, voxelSize: 0.25, skipBottom: true });
  batch.addBox(-114, -0.25, -36, -68, 0.0, -32, PALETTE.plazaTileLight, { mat: MAT.TILE, voxelSize: 0.25, skipBottom: true });

  // Right deck framing Surf Simulator & Water Coaster splashdown (x = +54..+125)
  batch.addBox(54, -0.25, -36, 72, 0.0, 53, PALETTE.plazaTileLight, { mat: MAT.TILE, voxelSize: 0.25, skipBottom: true });
  batch.addBox(110, -0.25, -36, 125, 0.0, 53, PALETTE.plazaTileLight, { mat: MAT.TILE, voxelSize: 0.25, skipBottom: true });
  batch.addBox(72, -0.25, 36, 110, 0.0, 53, PALETTE.plazaTileLight, { mat: MAT.TILE, voxelSize: 0.25, skipBottom: true });
  batch.addBox(72, -0.25, 4, 110, 0.0, 12, PALETTE.plazaTileLight, { mat: MAT.TILE, voxelSize: 0.25, skipBottom: true });
  batch.addBox(72, -0.25, -36, 110, 0.0, -30, PALETTE.plazaTileLight, { mat: MAT.TILE, voxelSize: 0.25, skipBottom: true });

  // Center deck flanking Wave Pool behind & sides
  batch.addBox(-54, -0.25, -36, 54, 0.0, -22, PALETTE.plazaTileLight, { mat: MAT.TILE, voxelSize: 0.25, skipBottom: true });
  batch.addBox(-56, -0.25, 48, 56, 0.25, 53, PALETTE.plazaTileLight, { mat: MAT.TILE, voxelSize: 0.25, skipBottom: true });

  // =========================================================================
  // 3. SUPER WAVE POOL & WIDE CREAM-WHITE BEACH (Center Middle Row)
  // =========================================================================
  // Stepped fan-shaped Wave Pool basin & flanking decks!
  for (let z = -22; z < 26; z += 1.0) {
    const hw = snap(wavePoolHalfWidth(z + 0.5), 0.5);
    const tDepth = 1.0 - clamp((z - (-22)) / 48, 0, 1); // 1 at deep north wall, 0 at beach
    const floorY = snap(-0.15 - 2.35 * Math.pow(tDepth, 0.85), 0.25);

    // Underwater tiled pool floor (receives live animated caustics!)
    const floorCol = ((Math.floor(z / 4) % 2 === 0) ? PALETTE.poolTileLight : PALETTE.poolTileCyan);
    batch.addBox(-hw, floorY - 0.25, z, hw, floorY, z + 1.0, floorCol, { mat: MAT.POOL_FLOOR, voxelSize: 0.5, skipBottom: true });

    // Stepped pool side walls & clean white tile coping rim
    batch.addBox(-hw - 1.0, floorY, z, -hw, 0.125, z + 1.0, PALETTE.poolRimWhite, { mat: MAT.TILE, voxelSize: 0.25 });
    batch.addBox(hw, floorY, z, hw + 1.0, 0.125, z + 1.0, PALETTE.poolRimWhite, { mat: MAT.TILE, voxelSize: 0.25 });

    // Flanking deck filling out to x = +/-54 (wood cabana strip & tiled side deck)
    if (hw + 1.0 < 54) {
      batch.addBox(-54, -0.25, z, -hw - 1.0, 0.0, z + 1.0, PALETTE.plazaTileAlt, { mat: MAT.TILE, voxelSize: 0.5, skipBottom: true });
      batch.addBox(hw + 1.0, -0.25, z, 54, 0.0, z + 1.0, PALETTE.plazaTileAlt, { mat: MAT.TILE, voxelSize: 0.5, skipBottom: true });
    }
  }
  // Deep north wave pool wall (under Wave Maker building)
  batch.addBox(-23, -2.5, -23.0, 23, 0.25, -22.0, PALETTE.poolTileDeep, { mat: MAT.TILE, voxelSize: 0.25 });

  // Wide Cream-White Voxel Sandy Beach (z = +24..+48, x = -54..+54), gently sloping into shallows!
  for (let z = 24; z < 48; z += 1.0) {
    const t = (z - 24) / 24;
    const sandY = snap(-0.15 + t * 0.90, 0.25);
    const col = z < 28 ? PALETTE.sandWet : (z % 4 < 2 ? PALETTE.sandLight : PALETTE.sandMid);
    batch.addBox(-54, -0.5, z, 54, sandY, z + 1.0, col, { mat: MAT.SAND, voxelSize: 0.25, skipBottom: true });
  }

  // Subdivided Fan-shaped Wave Pool Water Mesh (fitted tightly inside stepped fan walls!)
  const wpSegX = 56;
  const wpSegZ = 48;
  const wpPos = [];
  const wpUV = [];
  const wpDepth = [];
  const wpIdx = [];
  for (let iz = 0; iz <= wpSegZ; iz++) {
    const tz = iz / wpSegZ; // 0 at deep wall (-22), 1 at shore (+26)
    const z = -22 + tz * 48;
    const hw = wavePoolHalfWidth(z) + 0.1;
    const depth = 1.0 - Math.pow(tz, 0.85);
    for (let ix = 0; ix <= wpSegX; ix++) {
      const tx = ix / wpSegX;
      const x = -hw + tx * hw * 2;
      wpPos.push(x, -0.15, z);
      wpUV.push(tx, tz);
      wpDepth.push(depth);
    }
  }
  for (let iz = 0; iz < wpSegZ; iz++) {
    for (let ix = 0; ix < wpSegX; ix++) {
      const a = iz * (wpSegX + 1) + ix;
      const b = a + 1;
      const c = a + (wpSegX + 1);
      const d = c + 1;
      wpIdx.push(a, c, b, b, c, d);
    }
  }
  const wpGeo = new THREE.BufferGeometry();
  wpGeo.setAttribute('position', new THREE.Float32BufferAttribute(wpPos, 3));
  wpGeo.setAttribute('uv', new THREE.Float32BufferAttribute(wpUV, 2));
  wpGeo.setAttribute('aDepth', new THREE.Float32BufferAttribute(wpDepth, 1));
  wpGeo.setIndex(wpIdx);
  wpGeo.computeVertexNormals();
  const wavePoolWater = new THREE.Mesh(
    wpGeo,
    createWaterMaterial(1, { shallowColor: 0x22f2ff, deepColor: 0x056fe0, opacity: 0.85 })
  );
  wavePoolWater.renderOrder = 2;
  group.add(wavePoolWater);

  // =========================================================================
  // 4. CLOSED-LOOP LAZY RIVER CHANNEL, WATER RIBBON, DOCKS & 5 BRIDGES (§6 & §2.4)
  // =========================================================================
  const riverSegs = 220;
  const rWaterPos = [];
  const rWaterUV = [];
  const rWaterDepth = [];
  const rWaterIdx = [];
  const riverLen = LAZY_RIVER_CURVE.getLength();
  const upVec = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i <= riverSegs; i++) {
    const u = i / riverSegs;
    const p = LAZY_RIVER_CURVE.getPointAt(u % 1);
    const t = LAZY_RIVER_CURVE.getTangentAt(u % 1).normalize();
    const right = new THREE.Vector3().crossVectors(t, upVec).normalize();

    const pL = p.clone().addScaledVector(right, -LAZY_RIVER_HALF_W);
    const pR = p.clone().addScaledVector(right, LAZY_RIVER_HALF_W);

    rWaterPos.push(pL.x, -0.20, pL.z, pR.x, -0.20, pR.z);
    rWaterUV.push(0, u * riverLen * 0.25, 1, u * riverLen * 0.25);
    rWaterDepth.push(0.28, 0.28);

    // Emit stepped voxel channel floor & walls every step!
    if (i < riverSegs) {
      const gx = snap(p.x, 0.5);
      const gz = snap(p.z, 0.5);
      // Channel bed
      batch.addBox(gx - 5.25, -1.5, gz - 5.25, gx + 5.25, -1.25, gz + 5.25, PALETTE.poolTileCyan, { mat: MAT.POOL_FLOOR, voxelSize: 0.5, skipBottom: true });

      // Stepped outer & inner coping curbs along both banks
      const outP = p.clone().addScaledVector(right, LAZY_RIVER_HALF_W + 0.5);
      const inP = p.clone().addScaledVector(right, -(LAZY_RIVER_HALF_W + 0.5));
      batch.addBox(snap(outP.x, 0.25) - 0.5, -1.25, snap(outP.z, 0.25) - 0.5, snap(outP.x, 0.25) + 0.5, 0.25, snap(outP.z, 0.25) + 0.5, PALETTE.poolRimWhite, { mat: MAT.TILE, voxelSize: 0.25 });
      batch.addBox(snap(inP.x, 0.25) - 0.5, -1.25, snap(inP.z, 0.25) - 0.5, snap(inP.x, 0.25) + 0.5, 0.25, snap(inP.z, 0.25) + 0.5, PALETTE.poolRimWhite, { mat: MAT.TILE, voxelSize: 0.25 });
    }
  }
  for (let i = 0; i < riverSegs; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    rWaterIdx.push(a, c, b, b, c, d);
  }
  const rGeo = new THREE.BufferGeometry();
  rGeo.setAttribute('position', new THREE.Float32BufferAttribute(rWaterPos, 3));
  rGeo.setAttribute('uv', new THREE.Float32BufferAttribute(rWaterUV, 2));
  rGeo.setAttribute('aDepth', new THREE.Float32BufferAttribute(rWaterDepth, 1));
  rGeo.setIndex(rWaterIdx);
  rGeo.computeVertexNormals();
  const lazyRiverWater = new THREE.Mesh(
    rGeo,
    createWaterMaterial(2, { shallowColor: 0x50f4ff, deepColor: 0x1ba2f5, opacity: 0.76, flowSpeed: 2.2 })
  );
  lazyRiverWater.renderOrder = 2;
  group.add(lazyRiverWater);

  // --- 5 DISTINCT BRIDGES OVER LAZY RIVER (§2.4) ---
  // Bridge 1: Grand Main Central Bridge (x = -9..+9, z = +52..+67) linking Entrance Plaza (y=2.5) to Beach (y=0.75)
  for (let iz = 0; iz < 16; iz++) {
    const tz = iz / 15; // 0 at south (z=67, y=2.5), 1 at north (z=52, y=0.75)
    const archH = Math.sin(tz * Math.PI) * 1.15;
    const yDeck = snap(lerpSimple(2.5, 0.75, tz) + archH, 0.25);
    const z0 = 67 - iz;
    batch.addBox(-8.5, yDeck - 0.5, z0 - 1.0, 8.5, yDeck, z0, PALETTE.whiteWarm, { mat: MAT.TILE });
    // Sky-blue center mosaic stripe
    batch.addBox(-2.0, yDeck, z0 - 1.0, 2.0, yDeck + 0.125, z0, PALETTE.skyLight, { mat: MAT.TILE, voxelSize: 0.125 });
    // Crisp white + sky-blue balustrades on left & right
    batch.addBox(-8.5, yDeck, z0 - 1.0, -7.75, yDeck + 1.125, z0, PALETTE.whitePure, { mat: MAT.PAINT });
    batch.addBox(7.75, yDeck, z0 - 1.0, 8.5, yDeck + 1.125, z0, PALETTE.whitePure, { mat: MAT.PAINT });
    batch.addBox(-8.5, yDeck + 1.125, z0 - 1.0, -7.75, yDeck + 1.375, z0, PALETTE.skyBlue, { mat: MAT.PAINT });
    batch.addBox(7.75, yDeck + 1.125, z0 - 1.0, 8.5, yDeck + 1.375, z0, PALETTE.skyBlue, { mat: MAT.PAINT });
  }
  // Bridge 1 decorative gateway pillars & lemon caps
  for (const bx of [-8.125, 8.125]) {
    for (const bz of [53, 66]) {
      batch.addBox(bx - 0.5, 0.0, bz - 0.5, bx + 0.5, 4.25, bz + 0.5, PALETTE.whitePure, { mat: MAT.PAINT });
      batch.addBox(bx - 0.625, 4.25, bz - 0.625, bx + 0.625, 4.625, bz + 0.625, PALETTE.lemon, { mat: MAT.PAINT, voxelSize: 0.125 });
    }
  }

  // Bridge 2: West Timber Boardwalk Bridge (木栈桥) at x = -139..-123, z = +8..+15
  for (let ix = 0; ix < 16; ix++) {
    const tx = ix / 15;
    const yDeck = snap(0.25 + Math.sin(tx * Math.PI) * 1.75, 0.25);
    const x0 = -139 + ix;
    batch.addBox(x0, yDeck - 0.375, 8.5, x0 + 1.0, yDeck, 14.5, (ix % 2 === 0 ? PALETTE.woodLight : PALETTE.woodMid), { mat: MAT.WOOD });
    if (ix % 3 === 0 || ix === 15) {
      batch.addBox(x0 + 0.25, yDeck, 8.5, x0 + 0.625, yDeck + 1.25, 8.875, PALETTE.woodDark, { mat: MAT.WOOD, voxelSize: 0.125 });
      batch.addBox(x0 + 0.25, yDeck, 14.125, x0 + 0.625, yDeck + 1.25, 14.5, PALETTE.woodDark, { mat: MAT.WOOD, voxelSize: 0.125 });
    }
    // Handrail top bar
    batch.addBox(x0, yDeck + 1.0, 8.5, x0 + 1.0, yDeck + 1.25, 8.875, PALETTE.woodLight, { mat: MAT.WOOD, voxelSize: 0.125 });
    batch.addBox(x0, yDeck + 1.0, 14.125, x0 + 1.0, yDeck + 1.25, 14.5, PALETTE.woodLight, { mat: MAT.WOOD, voxelSize: 0.125 });
  }

  // Bridge 3: South-East White-Blue Arch Bridge (拱桥) at x = +84..+92, z = +51..+67
  for (let iz = 0; iz < 16; iz++) {
    const tz = iz / 15;
    const archY = snap(lerpSimple(2.0, 0.0, tz) + Math.sin(tz * Math.PI) * 2.4, 0.25);
    const z0 = 67 - iz;
    batch.addBox(84.5, archY - 0.5, z0 - 1.0, 91.5, archY, z0, PALETTE.whitePure, { mat: MAT.TILE });
    // Stepped sky-blue arch rib underneath
    batch.addBox(84.25, archY - 1.0, z0 - 1.0, 84.75, archY + 1.25, z0, PALETTE.skyBlue, { mat: MAT.PAINT });
    batch.addBox(91.25, archY - 1.0, z0 - 1.0, 91.75, archY + 1.25, z0, PALETTE.skyBlue, { mat: MAT.PAINT });
    batch.addBox(84.25, archY + 1.25, z0 - 1.0, 84.75, archY + 1.5, z0, PALETTE.whitePure, { mat: MAT.PAINT });
    batch.addBox(91.25, archY + 1.25, z0 - 1.0, 91.75, archY + 1.5, z0, PALETTE.whitePure, { mat: MAT.PAINT });
  }

  // Bridge 4: South-West Pastel Kids Arch Bridge at x = -90..-82, z = +51..+67
  for (let iz = 0; iz < 16; iz++) {
    const tz = iz / 15;
    const archY = snap(lerpSimple(1.0, 0.0, tz) + Math.sin(tz * Math.PI) * 2.1, 0.25);
    const z0 = 67 - iz;
    batch.addBox(-89.5, archY - 0.5, z0 - 1.0, -82.5, archY, z0, PALETTE.whiteWarm, { mat: MAT.TILE });
    const railCol = iz % 2 === 0 ? PALETTE.sakura : PALETTE.lemon;
    batch.addBox(-89.75, archY, z0 - 1.0, -89.25, archY + 1.125, z0, railCol, { mat: MAT.PAINT });
    batch.addBox(-82.75, archY, z0 - 1.0, -82.25, archY + 1.125, z0, railCol, { mat: MAT.PAINT });
  }

  // Bridge 5: North-West Mountain Tunnel Overpass (隧道上方的山路) at x = -60..-28, z = -49..-35
  // Massive vaulted stepped-voxel rock tunnel over the Lazy River with glowing interior & scenic road on top!
  for (let ix = -60; ix < -28; ix += 2) {
    // North & south massive rock abutments
    batch.addBox(ix, -1.5, -51, ix + 2, 5.25, -47.5, PALETTE.rockMid, { mat: MAT.ROCK, voxelSize: 0.5 });
    batch.addBox(ix, -1.5, -36.5, ix + 2, 5.25, -33.5, PALETTE.rockMid, { mat: MAT.ROCK, voxelSize: 0.5 });
    // Vaulted rock roof arching smoothly over river (clearance y = 3.25..4.5 inside!)
    batch.addBox(ix, 3.25, -48.0, ix + 2, 5.25, -45.5, PALETTE.rockDark, { mat: MAT.ROCK, voxelSize: 0.5 });
    batch.addBox(ix, 4.0, -45.5, ix + 2, 5.5, -38.5, PALETTE.rockMid, { mat: MAT.ROCK, voxelSize: 0.5 });
    batch.addBox(ix, 3.25, -38.5, ix + 2, 5.25, -36.0, PALETTE.rockDark, { mat: MAT.ROCK, voxelSize: 0.5 });
    // Lush grass crown & paved mountain road across the tunnel top!
    batch.addBox(ix, 5.25, -50.5, ix + 2, 5.75, -46.0, PALETTE.grassBright, { mat: MAT.FOLIAGE, voxelSize: 0.5 });
    batch.addBox(ix, 5.5, -46.0, ix + 2, 5.875, -38.0, PALETTE.plazaTileLight, { mat: MAT.TILE, voxelSize: 0.25 });
    batch.addBox(ix, 5.25, -38.0, ix + 2, 5.75, -34.0, PALETTE.grassBright, { mat: MAT.FOLIAGE, voxelSize: 0.5 });
    // Wooden scenic fence along tunnel road
    if (ix % 4 === 0) {
      batch.addBox(ix, 5.875, -38.25, ix + 0.25, 7.0, -38.0, PALETTE.woodDark, { mat: MAT.WOOD });
      batch.addBox(ix, 5.875, -46.0, ix + 0.25, 7.0, -45.75, PALETTE.woodDark, { mat: MAT.WOOD });
    }
  }
  // Mountain road top railings & north-side access stairs onto mountain walkway (keeping both river tunnel portals 100% clear!)
  batch.addBox(-60, 6.75, -38.25, -28, 7.0, -38.0, PALETTE.woodLight, { mat: MAT.WOOD });
  batch.addBox(-60, 6.75, -46.0, -28, 7.0, -45.75, PALETTE.woodLight, { mat: MAT.WOOD });
  batch.addStairs(-44, 0.25, -56, -44, 5.5, -50, 6.0, PALETTE.rockLight, { mat: MAT.TILE });

  // Bonus Bridge 6: North-East Mint Footbridge at x = +69..+75, z = -49..-35 (linking to Family Slide Zone)
  for (let iz = 0; iz < 14; iz++) {
    const tz = iz / 13;
    const archY = snap(0.0 + Math.sin(tz * Math.PI) * 2.25, 0.25);
    const z0 = -35 - iz;
    batch.addBox(69.5, archY - 0.5, z0 - 1.0, 74.5, archY, z0, PALETTE.whitePure, { mat: MAT.TILE });
    batch.addBox(69.25, archY, z0 - 1.0, 69.625, archY + 1.125, z0, PALETTE.mint, { mat: MAT.PAINT });
    batch.addBox(74.375, archY, z0 - 1.0, 74.75, archY + 1.125, z0, PALETTE.mint, { mat: MAT.PAINT });
  }

  // Two Lazy River Embarkation Docks (码头, §6) at (-58, +64.5) and (+58, +64.5)
  for (const dx of [-58, 58]) {
    // Timber dock deck & stepped entry stairs into river
    batch.addBox(dx - 4.5, 0.0, 64.0, dx + 4.5, 0.375, 68.0, PALETTE.woodLight, { mat: MAT.WOOD });
    for (let st = 0; st < 4; st++) {
      batch.addBox(dx - 3.0, -0.25 * (st + 1), 63.25 - st * 0.5, dx + 3.0, 0.125 - 0.25 * st, 64.0 - st * 0.5, PALETTE.poolRimWhite, { mat: MAT.TILE });
    }
    // Chrome handrails
    for (const rx of [dx - 3.0, dx + 3.0]) {
      batch.addBox(rx - 0.125, -0.5, 62.0, rx + 0.125, 1.375, 62.25, PALETTE.metalChrome, { mat: MAT.METAL, voxelSize: 0.125 });
      batch.addBox(rx - 0.125, 0.25, 64.25, rx + 0.125, 1.5, 64.5, PALETTE.metalChrome, { mat: MAT.METAL, voxelSize: 0.125 });
      batch.addSteppedBeam([rx, 1.25, 62.125], [rx, 1.45, 64.375], 0.1, PALETTE.metalChrome, { mat: MAT.METAL, voxelSize: 0.125 });
    }
    // Tube storage rack stacked with colorful empty voxel swim rings!
    batch.addBox(dx + 5.25, 0.125, 64.5, dx + 7.75, 0.375, 67.5, PALETTE.whitePure, { mat: MAT.PAINT });
    batch.addBox(dx + 6.375, 0.375, 65.875, dx + 6.625, 3.25, 66.125, PALETTE.skyBlue, { mat: MAT.METAL });
    const stackCols = [PALETTE.lemon, PALETTE.sakura, PALETTE.skyLight, PALETTE.mint, PALETTE.lemon];
    for (let k = 0; k < stackCols.length; k++) {
      batch.addSteppedRing(dx + 6.5, 0.65 + k * 0.45, 66.0, 0.85, 0.35, 0.375, stackCols[k], 'xz', { mat: MAT.SLIDE, voxelSize: 0.125 });
    }
  }

  // =========================================================================
  // 5. FRONT ROW TERRACES (Entrance Plaza, Kids Splash Zone, Dining Street)
  // =========================================================================
  // --- Front-Center: Elevated Entrance Plaza (y = +2.5, x = -46..+46, z = +68..+116) ---
  batch.addBox(-46, -0.25, 68, 46, 2.5, 116, PALETTE.plazaTileLight, { mat: MAT.TILE, voxelSize: 0.5, skipBottom: true });
  // Decorative Concentric Circle & Wave Plaza Mosaic Patterns (§4)
  batch.addSteppedRing(0, 2.56, 88, 14.0, 12.0, 0.125, PALETTE.skyBlue, 'xz', { mat: MAT.TILE, voxelSize: 0.25 });
  batch.addSteppedRing(0, 2.56, 88, 10.0, 8.75, 0.125, PALETTE.lemon, 'xz', { mat: MAT.TILE, voxelSize: 0.25 });
  batch.addSteppedRing(0, 2.56, 88, 6.25, 5.25, 0.125, PALETTE.skyLight, 'xz', { mat: MAT.TILE, voxelSize: 0.25 });
  // Flowing wave bands left & right of central circle
  for (let wx = -42; wx <= 42; wx += 1.0) {
    if (Math.abs(wx) < 15) continue;
    const wz1 = snap(88 + Math.sin(wx * 0.22) * 3.5, 0.25);
    const wz2 = snap(96 + Math.cos(wx * 0.22) * 3.0, 0.25);
    batch.addBox(wx, 2.5, wz1 - 0.5, wx + 1.0, 2.625, wz1 + 0.5, PALETTE.skyLight, { mat: MAT.TILE, voxelSize: 0.25 });
    batch.addBox(wx, 2.5, wz2 - 0.375, wx + 1.0, 2.625, wz2 + 0.375, PALETTE.lemonLight, { mat: MAT.TILE, voxelSize: 0.25 });
  }
  // Wide ceremonial front steps descending from Plaza down to Entrance Boulevard (z = +116..+122)
  batch.addStairs(0, 0.25, 122, 0, 2.5, 116, 28.0, PALETTE.whiteWarm, { mat: MAT.TILE });
  // Wide steps & ramps from Plaza down to Kids Zone (-X) and Dining Street (+X) and Promenade (-Z)
  batch.addStairs(-52, 1.0, 88, -46, 2.5, 88, 12.0, PALETTE.whiteWarm, { mat: MAT.TILE });
  batch.addStairs(52, 2.0, 88, 46, 2.5, 88, 12.0, PALETTE.whiteWarm, { mat: MAT.TILE });
  batch.addStairs(-26, 0.0, 64, -26, 2.5, 68, 14.0, PALETTE.whiteWarm, { mat: MAT.TILE });
  batch.addStairs(26, 0.0, 64, 26, 2.5, 68, 14.0, PALETTE.whiteWarm, { mat: MAT.TILE });

  // --- Front-Left: Kids Water Castle Terrace (y = +1.0) surrounding recessed Shallow Splash Pool ---
  batch.addBox(-148, -0.25, 66, -54, 1.0, 72, PALETTE.plazaTileAlt, { mat: MAT.TILE, voxelSize: 0.5, skipBottom: true });
  batch.addBox(-148, -0.25, 102, -54, 1.0, 112, PALETTE.plazaTileAlt, { mat: MAT.TILE, voxelSize: 0.5, skipBottom: true });
  batch.addBox(-148, -0.25, 72, -132, 1.0, 102, PALETTE.plazaTileAlt, { mat: MAT.TILE, voxelSize: 0.5, skipBottom: true });
  batch.addBox(-68, -0.25, 72, -54, 1.0, 102, PALETTE.plazaTileAlt, { mat: MAT.TILE, voxelSize: 0.5, skipBottom: true });
  // Colorful pastel safety border around Kids Splash Pool (x = -132..-68, z = +72..+102)
  batch.addBox(-133, 1.0, 71, -67, 1.25, 72, PALETTE.skyLight, { mat: MAT.TILE });
  batch.addBox(-133, 1.0, 102, -67, 1.25, 103, PALETTE.skyLight, { mat: MAT.TILE });
  batch.addBox(-133, 1.0, 71, -132, 1.25, 103, PALETTE.lemon, { mat: MAT.TILE });
  batch.addBox(-68, 1.0, 71, -67, 1.25, 103, PALETTE.lemon, { mat: MAT.TILE });
  // Recessed shallow splash pool tiled floor (y = +0.55, water at +0.96 -> clear bright turquoise!)
  batch.addBox(-132, 0.25, 72, -68, 0.55, 102, PALETTE.poolTileCyan, { mat: MAT.POOL_FLOOR, voxelSize: 0.5 });

  // --- Front-Right: Dining Street & Overlook Terrace (y = +2.0) ---
  batch.addBox(54, -0.25, 66, 148, 2.0, 112, PALETTE.plazaTileLight, { mat: MAT.TILE, voxelSize: 0.5, skipBottom: true });
  // Warm wood dining terrace overlooking Lazy River & Wave Pool (x = +58..+96, z = +66..+80)
  batch.addBox(58, 2.0, 66, 96, 2.25, 80, PALETTE.woodLight, { mat: MAT.WOOD, voxelSize: 0.25 });
  // Striped festive street paving down Dining Street (z = +82..+96)
  for (let dx = 60; dx < 142; dx += 4) {
    batch.addBox(dx, 2.0, 84, dx + 2, 2.125, 96, PALETTE.skyPale, { mat: MAT.TILE, voxelSize: 0.25 });
  }

  // =========================================================================
  // 6. MIDDLE-LEFT: ACTIVITY POOL & TERRACED ONSEN POOLS (§9)
  // =========================================================================
  // Activity Pool (x = -114..-68, z = +4..+40, floor y = -1.75, water y = -0.20)
  batch.addBox(-114, -2.0, 4, -68, -1.75, 40, PALETTE.poolTileCyan, { mat: MAT.POOL_FLOOR, voxelSize: 0.5, skipBottom: true });
  batch.addBox(-115, -1.75, 3, -67, 0.25, 4, PALETTE.poolRimWhite, { mat: MAT.TILE });
  batch.addBox(-115, -1.75, 40, -67, 0.25, 41, PALETTE.poolRimWhite, { mat: MAT.TILE });
  batch.addBox(-115, -1.75, 4, -114, 0.25, 40, PALETTE.poolRimWhite, { mat: MAT.TILE });
  batch.addBox(-68, -1.75, 4, -67, 0.25, 40, PALETTE.poolRimWhite, { mat: MAT.TILE });

  // Terraced Circular Onsen Pools (x = -112..-72, z = -32..-6): 4 cascading circles!
  const onsenSpecs = [
    { cx: -102, cz: -24, r: 7.5, y: 2.5 },
    { cx: -86, cz: -23, r: 6.5, y: 1.75 },
    { cx: -94, cz: -13, r: 7.0, y: 1.0 },
    { cx: -80, cz: -12, r: 5.5, y: 0.35 },
  ];
  for (const op of onsenSpecs) {
    // Stepped stone foundation strictly below pool floor so water fills basin cleanly!
    batch.addSteppedCylinder(op.cx, -0.25, op.y - 0.5, op.cz, op.r + 0.9, PALETTE.rockLight, { mat: MAT.ROCK, voxelSize: 0.25 });
    // Recessed luminous turquoise mineral pool floor
    batch.addSteppedCylinder(op.cx, op.y - 0.5, op.y - 0.25, op.cz, op.r - 0.15, PALETTE.poolTileCyan, { mat: MAT.POOL_FLOOR, voxelSize: 0.25 });
    // Crisp stepped stone rim wall framing the glowing mineral water!
    batch.addSteppedRing(op.cx, op.y + 0.0, op.cz, op.r + 0.85, op.r - 0.25, 0.75, PALETTE.rockLight, 'xz', { mat: MAT.ROCK, voxelSize: 0.25 });
  }
  // Onsen timber privacy deck platform
  batch.addBox(-114, 0.0, -33, -70, 0.25, -4, PALETTE.woodLight, { mat: MAT.WOOD, voxelSize: 0.25 });

  // =========================================================================
  // 7. MIDDLE-RIGHT: SURF SIMULATOR RAMP & WATER COASTER SPLASHDOWN POOL (§7.4)
  // =========================================================================
  // Water Coaster Splashdown Pool (x = +74..+110, z = -30..+4)
  batch.addBox(74, -1.75, -30, 110, -1.5, 4, PALETTE.poolTileLight, { mat: MAT.POOL_FLOOR, voxelSize: 0.5, skipBottom: true });
  batch.addBox(73, -1.5, -31, 111, 0.25, -30, PALETTE.poolRimWhite, { mat: MAT.TILE });
  batch.addBox(73, -1.5, 4, 111, 0.25, 5, PALETTE.poolRimWhite, { mat: MAT.TILE });
  batch.addBox(73, -1.5, -30, 74, 0.25, 4, PALETTE.poolRimWhite, { mat: MAT.TILE });
  batch.addBox(110, -1.5, -30, 111, 0.25, 4, PALETTE.poolRimWhite, { mat: MAT.TILE });

  // Surf Simulator (FlowRider) Sloped Padded Structure (x = +76..+104, z = +14..+34)
  for (let iz = 0; iz < 20; iz++) {
    const t = iz / 19; // 0 at bottom jet nozzle (z=34), 1 at high curl crest (z=14)
    const zPos = 34 - iz;
    const rampY = snap(0.35 + Math.pow(t, 1.45) * 4.25, 0.25);
    // Blue padded interior ramp body
    batch.addBox(78, 0.0, zPos - 1.0, 102, rampY, zPos, PALETTE.skyDeep, { mat: MAT.SLIDE });
    // White & lemon curved protective side walls
    batch.addBox(76.5, 0.0, zPos - 1.0, 78.0, rampY + 1.5, zPos, PALETTE.whitePure, { mat: MAT.PAINT });
    batch.addBox(102.0, 0.0, zPos - 1.0, 103.5, rampY + 1.5, zPos, PALETTE.whitePure, { mat: MAT.PAINT });
    batch.addBox(76.5, rampY + 1.5, zPos - 1.0, 78.0, rampY + 1.875, zPos, PALETTE.lemon, { mat: MAT.PAINT });
    batch.addBox(102.0, rampY + 1.5, zPos - 1.0, 103.5, rampY + 1.875, zPos, PALETTE.lemon, { mat: MAT.PAINT });
  }
  // Back top catch deck & curved shade ribs over Surf Simulator
  batch.addBox(76.5, 0.0, 11.5, 103.5, 5.25, 14.0, PALETTE.whiteWarm, { mat: MAT.PAINT });
  for (const az of [16, 22, 28]) {
    batch.addBox(76.5, 2.0, az - 0.375, 77.25, 8.5, az + 0.375, PALETTE.skyBlue, { mat: MAT.PAINT });
    batch.addBox(102.75, 2.0, az - 0.375, 103.5, 8.5, az + 0.375, PALETTE.skyBlue, { mat: MAT.PAINT });
    batch.addBox(76.5, 8.5, az - 0.375, 103.5, 9.125, az + 0.375, PALETTE.whitePure, { mat: MAT.PAINT });
  }
  // Spectator wooden bleachers on west side of Surf Simulator (x = +66..+73, z = +16..+34)
  for (let row = 0; row < 4; row++) {
    const rx = 73 - row * 1.5;
    batch.addBox(rx - 1.25, 0.0, 16, rx, 0.625 + row * 0.625, 34, (row % 2 === 0 ? PALETTE.woodLight : PALETTE.woodMid), { mat: MAT.WOOD });
  }
  // Surfboard rack on east side (x = +106, z = +18..+30)
  batch.addBox(105.5, 0.0, 18, 107.5, 0.5, 30, PALETTE.woodDark, { mat: MAT.WOOD });
  const boardCols = [PALETTE.lemon, PALETTE.sakura, PALETTE.mint, PALETTE.skyLight, PALETTE.coralOrange, PALETTE.lavender];
  for (let b = 0; b < 6; b++) {
    const bz = 19.2 + b * 1.9;
    batch.addBox(106.25, 0.5, bz - 0.125, 106.625, 3.0, bz + 0.125, boardCols[b], { mat: MAT.SLIDE, voxelSize: 0.125 });
    batch.addBox(106.25, 3.0, bz - 0.125, 106.5, 3.375, bz + 0.125, PALETTE.whitePure, { mat: MAT.SLIDE, voxelSize: 0.125 });
  }

  // Surf Simulator high-speed surging water plane (mode = 4)
  const surfGeo = new THREE.PlaneGeometry(23.5, 20.5, 28, 32);
  const sp = surfGeo.attributes.position;
  const sDepth = new Float32Array(sp.count);
  for (let i = 0; i < sp.count; i++) {
    const localX = sp.getX(i); // -11.75..11.75
    const localY = sp.getY(i); // -10.25..10.25 (bottom to top)
    const t = (localY + 10.25) / 20.5;
    const wz = 34.0 - t * 20.0;
    const wy = 0.52 + Math.pow(t, 1.45) * 4.25;
    sp.setXYZ(i, 90.0 + localX, wy, wz);
    sDepth[i] = 0.25;
  }
  surfGeo.setAttribute('aDepth', new THREE.BufferAttribute(sDepth, 1));
  surfGeo.computeVertexNormals();
  const surfWater = new THREE.Mesh(
    surfGeo,
    createWaterMaterial(4, { shallowColor: 0x5df7ff, deepColor: 0x1ca4f7, opacity: 0.92 })
  );
  surfWater.renderOrder = 3;
  group.add(surfWater);

  // =========================================================================
  // 8. BACK ROW: TERRACED SLIDE MOUNTAIN & SPLASHDOWN POOLS (§2.3 & §7)
  // =========================================================================
  // Splashdown pools lined cleanly along mountain foot (z = -66..-52)
  const splashPools = [
    // Far-West Extreme (Black Hole + Funnel + Half-pipe + Space Bowl)
    { x0: -138, x1: -102, z0: -64, z1: -52 },
    { x0: -96, x1: -56, z0: -72, z1: -52 },
    // Center Clear Sky Tower (Double Helix + Vertical Drop + AquaLoop + Rainbow 6-Lane Racer)
    { x0: -38, x1: -16, z0: -64, z1: -52 },
    { x0: -14, x1: 24, z0: -64, z1: -52 },
    { x0: 26, x1: 48, z0: -62, z1: -51 },
    // East Family Zone (Twin tubes + Family Raft + Short Wave Slides)
    { x0: 54, x1: 112, z0: -64, z1: -52 },
  ];
  for (const spPool of splashPools) {
    batch.addBox(spPool.x0, -1.25, spPool.z0, spPool.x1, -1.0, spPool.z1, PALETTE.poolTileLight, { mat: MAT.POOL_FLOOR, voxelSize: 0.5, skipBottom: true });
    batch.addBox(spPool.x0 - 0.5, -1.0, spPool.z0 - 0.5, spPool.x1 + 0.5, 0.25, spPool.z0, PALETTE.poolRimWhite, { mat: MAT.TILE });
    batch.addBox(spPool.x0 - 0.5, -1.0, spPool.z1, spPool.x1 + 0.5, 0.25, spPool.z1 + 0.5, PALETTE.poolRimWhite, { mat: MAT.TILE });
    batch.addBox(spPool.x0 - 0.5, -1.0, spPool.z0, spPool.x0, 0.25, spPool.z1, PALETTE.poolRimWhite, { mat: MAT.TILE });
    batch.addBox(spPool.x1, -1.0, spPool.z0, spPool.x1 + 0.5, 0.25, spPool.z1, PALETTE.poolRimWhite, { mat: MAT.TILE });
  }

  // Quantized Terraced Slide Mountain (2.0m stepped voxel columns with crisp rock cliffs & grass crowns!)
  const cellStep = 2.0;
  for (let mx = -152; mx < 152; mx += cellStep) {
    for (let mz = -116; mz < -46; mz += cellStep) {
      const cx = mx + cellStep * 0.5;
      const cz = mz + cellStep * 0.5;
      const h = getMountainHeight(cx, cz);
      if (h < 0.75) continue;

      // Determine local slope to separate cliff faces (warm faceted rock) from flat terraces (lush green grass)
      const hN = getMountainHeight(cx, cz - cellStep);
      const hS = getMountainHeight(cx, cz + cellStep);
      const hW = getMountainHeight(cx - cellStep, cz);
      const hE = getMountainHeight(cx + cellStep, cz);
      const maxDrop = Math.max(h - hN, h - hS, h - hW, h - hE);

      const isWaterfallZone = (Math.abs(cx - 24) < 5 && cz > -84 && cz < -47) ||
        (Math.abs(cx - 4) < 5 && cz > -82 && cz < -56) ||
        (Math.abs(cx - (-44)) < 4.5 && cz > -88 && cz < -62);

      const rockCol = isWaterfallZone
        ? PALETTE.rockWet
        : ((Math.floor(mx + mz) & 4) === 0 ? PALETTE.rockLight : PALETTE.rockMid);

      // Rock cliff base from ground to (h - 0.5)
      const rockTop = Math.max(0.5, h - 0.5);
      batch.addBox(mx, 0.0, mz, mx + cellStep, rockTop, mz + cellStep, rockCol, {
        mat: MAT.ROCK,
        voxelSize: 0.5,
        skipBottom: true,
        skipTop: maxDrop < 1.8 && !isWaterfallZone,
      });

      // Top cap: lush grass terrace unless steep sheer rock cliff or waterfall channel!
      if (isWaterfallZone) {
        batch.addBox(mx, rockTop, mz, mx + cellStep, h, mz + cellStep, PALETTE.rockWet, { mat: MAT.ROCK, voxelSize: 0.5, skipBottom: true });
      } else if (maxDrop >= 2.2) {
        batch.addBox(mx, rockTop, mz, mx + cellStep, h, mz + cellStep, PALETTE.rockLight, { mat: MAT.ROCK, voxelSize: 0.5, skipBottom: true });
      } else {
        // Tower plaza paved summit pads
        const onSummitPad =
          Math.hypot(cx - 0, cz - (-84)) < 11 ||
          Math.hypot(cx - (-92), cz - (-86)) < 9 ||
          Math.hypot(cx - 92, cz - (-86)) < 9;
        const capCol = onSummitPad
          ? PALETTE.plazaTileLight
          : (h > 11 ? PALETTE.grassBright : (h > 6 ? PALETTE.grassMid : PALETTE.grassLush));
        const capMat = onSummitPad ? MAT.TILE : MAT.FOLIAGE;
        batch.addBox(mx, rockTop, mz, mx + cellStep, h, mz + cellStep, capCol, { mat: capMat, voxelSize: 0.5, skipBottom: true });
      }
    }
  }

  // Overhanging rock ledge for Lazy River Waterfall Curtain (x = +17..+31, z = -48..-41, y = 4.5..6.5)
  batch.addBox(17, 0.0, -51, 31, 6.5, -47.5, PALETTE.rockMid, { mat: MAT.ROCK, voxelSize: 0.5 });
  batch.addBox(18, 4.75, -47.5, 30, 6.5, -43.5, PALETTE.rockWet, { mat: MAT.ROCK, voxelSize: 0.5 });
  batch.addBox(18.5, 6.5, -50.5, 29.5, 7.0, -44.0, PALETTE.grassBright, { mat: MAT.FOLIAGE, voxelSize: 0.5 });

  // =========================================================================
  // 9. CLEAR ANIMATED POOL WATER PLANES (Activity, Kids, Onsen, Splashdowns)
  // =========================================================================
  const clearWaterMat = createWaterMaterial(0, { shallowColor: 0x52f6ff, deepColor: 0x169ef5, opacity: 0.75 });
  const onsenWaterMat = createWaterMaterial(0, { shallowColor: 0x6efbe8, deepColor: 0x26d4cc, opacity: 0.80 });

  function addFlatWaterRect(x0, z0, x1, z1, y, depthVal, matRef) {
    const w = x1 - x0;
    const d = z1 - z0;
    const g = new THREE.PlaneGeometry(w, d, Math.max(4, Math.ceil(w / 4)), Math.max(4, Math.ceil(d / 4)));
    g.rotateX(-Math.PI / 2);
    const cnt = g.attributes.position.count;
    const da = new Float32Array(cnt).fill(depthVal);
    g.setAttribute('aDepth', new THREE.BufferAttribute(da, 1));
    const m = new THREE.Mesh(g, matRef);
    m.position.set((x0 + x1) * 0.5, y, (z0 + z1) * 0.5);
    m.renderOrder = 2;
    group.add(m);
  }

  // Activity Pool water
  addFlatWaterRect(-114, 4, -68, 40, -0.20, 0.55, clearWaterMat);
  // Water Coaster Splashdown Pool water
  addFlatWaterRect(74, -30, 110, 4, -0.20, 0.45, clearWaterMat);
  // Kids Shallow Splash Pool water
  addFlatWaterRect(-132, 72, -68, 102, 0.96, 0.14, clearWaterMat);
  // All Back-Row Slide Splashdown Pools water
  for (const spPool of splashPools) {
    addFlatWaterRect(spPool.x0, spPool.z0, spPool.x1, spPool.z1, -0.18, 0.38, clearWaterMat);
  }
  // Onsen Terraced Circular Pools water
  for (const op of onsenSpecs) {
    const cg = new THREE.CircleGeometry(op.r - 0.15, 24);
    cg.rotateX(-Math.PI / 2);
    const da = new Float32Array(cg.attributes.position.count).fill(0.28);
    cg.setAttribute('aDepth', new THREE.BufferAttribute(da, 1));
    const cm = new THREE.Mesh(cg, onsenWaterMat);
    cm.position.set(op.cx, op.y + 0.08, op.cz);
    cm.renderOrder = 2;
    group.add(cm);
  }

  // Build static terrain & pool geometry
  const terrainMesh = new THREE.Mesh(batch.buildGeometry(), voxelMat);
  terrainMesh.receiveShadow = true;
  terrainMesh.castShadow = false;
  group.add(terrainMesh);

  return {
    group,
    onsenSpecs,
    splashPools,
    lazyRiverCurve: LAZY_RIVER_CURVE,
  };
}
