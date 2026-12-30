import * as THREE from '../vendor/three.module.min.js';
import { MAT, PALETTE } from '../materials.js';
import { TerrainHeightfieldMesher } from '../voxelEngine.js';

export function createLazyRiverCurve() {
  const pts = [
    new THREE.Vector3(-95, 0.15, 47),
    new THREE.Vector3(-50, 0.15, 47.5),
    new THREE.Vector3(0, 0.15, 47),
    new THREE.Vector3(50, 0.15, 47.5),
    new THREE.Vector3(96, 0.15, 46.5),
    new THREE.Vector3(119, 0.15, 34),
    new THREE.Vector3(123, 0.15, 8),
    new THREE.Vector3(121, 0.15, -20),
    new THREE.Vector3(104, 0.15, -38),
    new THREE.Vector3(64, 0.15, -40.5),
    new THREE.Vector3(22, 0.15, -41),
    new THREE.Vector3(0, 0.15, -41),      // Inside glowing crystal mountain tunnel
    new THREE.Vector3(-22, 0.15, -41),
    new THREE.Vector3(-36, 0.15, -40.5),  // Behind rock waterfall curtain
    new THREE.Vector3(-72, 0.15, -40),
    new THREE.Vector3(-106, 0.15, -37),
    new THREE.Vector3(-121, 0.15, -18),
    new THREE.Vector3(-123, 0.15, 10),
    new THREE.Vector3(-118, 0.15, 35),
  ];
  return new THREE.CatmullRomCurve3(pts, true, 'centripetal', 0.5);
}

/**
 * Evaluates the fan-shaped Super Wave Pool bounds & floor depth.
 * Returns null if outside pool, or { floorY, waterDepth } if inside.
 */
export function evalWavePoolAt(x, z) {
  if (z < -28.0 || z > 15.5) return null;
  const t = (z + 28.0) / (15.5 + 28.0); // 0 at back deep wall, 1 at front zero-depth beach
  const halfW = 26.0 + t * 26.0;        // flares from 52m wide at back to 104m wide at beach!
  if (Math.abs(x) > halfW) return null;
  const floorY = -2.75 + Math.pow(t, 1.08) * 3.0; // -2.75m at back -> +0.25m at shoreline
  return { floorY, halfW, t };
}

export function buildTerrainAndRivers(structBuilder, signage) {
  const terrain = new TerrainHeightfieldMesher();
  const { nx, nz, xMin, zMin, hGrid, topCol, wallCol, matGrid } = terrain;
  const s = 0.25;

  // Helper to paint a cell directly
  const setCell = (ix, iz, gy, tCol, wCol, mat) => {
    if (ix < 0 || ix >= nx || iz < 0 || iz >= nz) return;
    const idx = iz * nx + ix;
    hGrid[idx] = gy;
    topCol[idx] = tCol;
    wallCol[idx] = wCol;
    matGrid[idx] = mat;
  };

  // 1. Base Pass: Mid-row lawns/decks, Front elevated terrace, Sandy Beach, and 3-tier Slide Mountain
  for (let iz = 0; iz < nz; iz++) {
    const wz = zMin + (iz + 0.5) * s;
    for (let ix = 0; ix < nx; ix++) {
      const wx = xMin + (ix + 0.5) * s;

      // Default mid-row lush summer lawn at y = +0.50m (gy = 2)
      let gy = 2;
      let tCol = ((Math.floor(wx * 0.5) + Math.floor(wz * 0.5)) & 1) === 0 ? PALETTE.GRASS_SUN : PALETTE.GRASS;
      let wCol = PALETTE.POOL_WALL;
      let mat = MAT.FOLIAGE;

      // Outer coastal sand strip on right & back edge facing Ocean Bay
      if (wx > 154 || wz < -111) {
        gy = 1;
        tCol = PALETTE.SAND;
        wCol = PALETTE.SAND_WARM;
        mat = MAT.SAND;
      }

      // Front Row Elevated Terrace (z >= 53): rises smoothly via grand stairs/ramp to y = +2.00m (gy = 8)
      if (wz >= 52.0) {
        if (wz < 57.5) {
          // Stepped terrace transition (z: 52..57.5 -> gy: 2..8)
          const stepT = Math.min(1, Math.max(0, (wz - 52.0) / 5.5));
          gy = 2 + Math.round(stepT * 6);
          if (Math.abs(wx) < 26) {
            // Wide central grand stairs & beach overlook ramp
            tCol = (gy & 1) === 0 ? PALETTE.TILE_CREAM : PALETTE.TILE_AQUA;
            wCol = PALETTE.WHITE_SOFT;
            mat = MAT.TILE;
          } else if (Math.abs(wx + 98) < 12 || Math.abs(wx - 82) < 12) {
            // Side bridge approach stairs
            tCol = PALETTE.TILE_CREAM;
            wCol = PALETTE.WHITE_SOFT;
            mat = MAT.TILE;
          } else {
            tCol = PALETTE.GRASS_SUN;
            wCol = PALETTE.ROCK_LIGHT;
            mat = MAT.ROCK;
          }
        } else {
          gy = 8; // y = +2.00m
          wCol = PALETTE.WHITE_SOFT;
          // Entrance Plaza mosaic (|x| <= 52, z in [57.5, 114])
          if (Math.abs(wx) <= 52 && wz <= 114) {
            mat = MAT.TILE;
            const rFountain = Math.hypot(wx, wz - 82.0);
            const waveBand = Math.sin(wx * 0.16) * 2.2;
            if (Math.abs(rFountain - 15.5) < 1.3 || Math.abs(rFountain - 23.5) < 1.2) {
              tCol = PALETTE.SKY_LIGHT;
            } else if (Math.abs(rFountain - 19.5) < 0.9) {
              tCol = PALETTE.TILE_YELLOW;
            } else if (Math.abs((wz - 66.0) - waveBand) < 1.2 || Math.abs((wz - 98.0) + waveBand) < 1.2) {
              tCol = PALETTE.TILE_BLUE;
            } else {
              tCol = PALETTE.TILE_CREAM;
            }
          } else if (wx > 54 && wx < 142 && wz >= 57.5 && wz <= 108) {
            // Food & Souvenir Street promenade & pool-view terrace
            mat = MAT.TILE;
            const checker = (Math.floor(wx * 0.5) + Math.floor(wz * 0.5)) & 1;
            tCol = wz < 73 ? PALETTE.WOOD_LIGHT : (checker ? PALETTE.TILE_CREAM : PALETTE.TILE_YELLOW);
            if (wz < 73) mat = MAT.WOOD;
          } else if (wx < -56 && wx > -142 && wz >= 57.5 && wz <= 108) {
            // Kids Water Play Zone deck
            mat = MAT.TILE;
            tCol = PALETTE.TILE_AQUA;
          }
        }
      }

      // East-West Front Boulevard Walkway (z in [57.5, 63], x in [-144, +144])
      if (wz >= 57.5 && wz <= 63.0 && Math.abs(wx) <= 144) {
        gy = 8;
        mat = MAT.TILE;
        tCol = Math.abs(wz - 60.25) < 0.6 ? PALETTE.TILE_BLUE : PALETTE.TILE_CREAM;
      }

      // Central Mid-Row Decks around Wave Pool & Creamy White Sandy Beach
      if (wz >= -34 && wz < 43.5 && Math.abs(wx) <= 64) {
        mat = MAT.TILE;
        tCol = PALETTE.TILE_CREAM;
        if (Math.abs(wx) > 53.5 && wz > -24 && wz < 20) {
          // Timber side decks for private cabanas
          mat = MAT.WOOD;
          tCol = PALETTE.WOOD_LIGHT;
        }
      }

      // Wide Creamy Off-White Sandy Beach in front of Wave Pool (§5)
      if (wz >= 13.5 && wz <= 42.5 && Math.abs(wx) <= 56.0) {
        const cornerTrim = Math.max(0, Math.abs(wx) - 46) * 0.45;
        if (wz <= 42.5 - cornerTrim) {
          gy = 2;
          mat = MAT.SAND;
          tCol = ((ix + iz * 3) % 7 === 0) ? PALETTE.SAND_WARM : PALETTE.SAND;
          wCol = PALETTE.SAND_WARM;
        }
      }

      // Fan-Shaped Super Wave Pool Basin (§5)
      const wp = evalWavePoolAt(wx, wz);
      if (wp) {
        const qFloor = Math.round(wp.floorY * 4);
        gy = Math.min(2, qFloor);
        if (wz > 14.2) {
          mat = MAT.SAND;
          tCol = PALETTE.SAND_WARM;
          wCol = PALETTE.SAND_WARM;
        } else {
          mat = MAT.TILE;
          wCol = PALETTE.POOL_WALL;
          tCol = wp.t < 0.36
            ? PALETTE.POOL_FLOOR_DEEP
            : (wp.t < 0.72 ? PALETTE.POOL_FLOOR_MID : PALETTE.POOL_FLOOR_SHALLOW);
          // Subtle lane stripes on wave pool floor
          if (Math.abs((wx % 10 + 10) % 10 - 5) < 0.32 && wp.t < 0.85) {
            tCol = PALETTE.SKY_LIGHT;
          }
        }
      }

      // Mid-Left Deck (Activity Pool & Hot Springs oasis)
      if (wx >= -114 && wx <= -64 && wz >= -32 && wz <= 36) {
        gy = 2;
        if (wz < -4) {
          mat = MAT.WOOD;
          tCol = PALETTE.WOOD_LIGHT;
        } else {
          mat = MAT.TILE;
          tCol = PALETTE.TILE_CREAM;
        }
      }

      // Mid-Right Deck (Surf Simulator & Water Coaster Finish Pool)
      if (wx >= 66 && wx <= 114 && wz >= -30 && wz <= 34) {
        gy = 2;
        mat = MAT.TILE;
        tCol = PALETTE.TILE_CREAM;
      }

      // Back-Row Foothill Promenade & Splashdown Deck (z in [-56, -34])
      if (wz >= -56 && wz <= -34 && Math.abs(wx) <= 148) {
        gy = 2;
        mat = MAT.TILE;
        tCol = (wz > -37.5 || wz < -53.5) ? PALETTE.TILE_CREAM : PALETTE.TILE_AQUA;
      }

      // Back-Row Man-Made Slide Mountain (z < -54, 3 terraced plateaus + rock cliffs + lush greenery §2.3)
      if (wz < -53.0 && wz > -113.0 && Math.abs(wx) < 154.0) {
        // Multi-peak mountain envelope: highest center summit (14m), medium west wing (10.5m), gentle east wing (8.0m)
        const dCenter = Math.hypot(wx * 0.72, (wz + 88.0) * 1.18);
        const hCenter = 14.25 * Math.max(0, 1.0 - Math.pow(dCenter / 46.0, 2.0));

        const dWest = Math.hypot((wx + 88.0) * 0.75, (wz + 83.0) * 1.25);
        const hWest = 10.75 * Math.max(0, 1.0 - Math.pow(dWest / 44.0, 2.0));

        const dEast = Math.hypot((wx - 88.0) * 0.72, (wz + 81.0) * 1.28);
        const hEast = 8.25 * Math.max(0, 1.0 - Math.pow(dEast / 46.0, 2.0));

        // Ridge bridge connecting central summit to west and east wings
        const ridgeZ = Math.exp(-Math.pow((wz + 84.0) / 21.0, 2.0));
        const ridgeX = Math.max(0, 1.0 - Math.pow(wx / 146.0, 2.0));
        const hRidge = 8.5 * ridgeZ * ridgeX;

        const rawMtn = Math.max(hCenter, hWest, hEast, hRidge);
        if (rawMtn > 0.6) {
          // Terraced anime rock/grass stepping (3 distinct terrace tiers + natural voxel rock facets)
          const facet = Math.sin(wx * 0.14) * Math.cos(wz * 0.16) * 0.55;
          let terraced = rawMtn + facet;
          // Flatten summit plateaus for the 3 slide towers
          if (Math.hypot(wx, wz + 88) < 13.5) terraced = 14.0;
          else if (Math.hypot(wx + 88, wz + 82) < 11.5) terraced = 10.5;
          else if (Math.hypot(wx - 88, wz + 80) < 11.5) terraced = 8.0;
          else {
            // Step into clean 1.25m / 0.5m mountain terrace ledges
            terraced = Math.round(terraced * 2.0) * 0.5;
          }

          const mGy = Math.max(2, Math.round(terraced * 4));
          if (mGy > gy) {
            gy = mGy;
            // Flat summit decks get clean tile; terrace tops get lush grass; steeper cliff bands get warm voxel rock!
            const isTowerPad =
              Math.hypot(wx, wz + 88) < 13.0 ||
              Math.hypot(wx + 88, wz + 82) < 11.0 ||
              Math.hypot(wx - 88, wz + 80) < 11.0;

            if (isTowerPad) {
              mat = MAT.TILE;
              tCol = PALETTE.TILE_CREAM;
              wCol = PALETTE.ROCK;
            } else if ((mGy % 6 === 0 || mGy % 6 === 1) && mGy < 52) {
              mat = MAT.ROCK;
              tCol = PALETTE.ROCK_LIGHT;
              wCol = PALETTE.ROCK;
            } else {
              mat = MAT.FOLIAGE;
              tCol = ((ix + iz) & 2) ? PALETTE.GRASS_SUN : PALETTE.LEAF_MID;
              wCol = PALETTE.ROCK;
            }
          }
        }
      }

      setCell(ix, iz, gy, tCol, wCol, mat);
    }
  }

  // Helper to carve or raise rectangular pool/terrace regions
  const carveRectPool = (x0, z0, x1, z1, floorY, floorCol = PALETTE.POOL_FLOOR_MID, rimY = 0.5) => {
    const ix0 = Math.max(2, terrain.worldToX(x0 - 0.75));
    const ix1 = Math.min(nx - 3, terrain.worldToX(x1 + 0.75));
    const iz0 = Math.max(2, terrain.worldToZ(z0 - 0.75));
    const iz1 = Math.min(nz - 3, terrain.worldToZ(z1 + 0.75));
    const floorGy = Math.round(floorY * 4);
    const rimGy = Math.round(rimY * 4);
    for (let iz = iz0; iz <= iz1; iz++) {
      const wz = zMin + (iz + 0.5) * s;
      for (let ix = ix0; ix <= ix1; ix++) {
        const wx = xMin + (ix + 0.5) * s;
        if (wx >= x0 && wx <= x1 && wz >= z0 && wz <= z1) {
          setCell(ix, iz, floorGy, floorCol, PALETTE.POOL_WALL, MAT.TILE);
        } else {
          setCell(ix, iz, rimGy, PALETTE.WHITE_SOFT, PALETTE.POOL_WALL, MAT.TILE);
        }
      }
    }
  };

  // Helper to carve or raise circular stepped voxel pools
  const paintCirclePool = (cx, cz, innerR, rimR, floorY, rimY, floorCol) => {
    const ix0 = Math.max(2, terrain.worldToX(cx - rimR - 0.5));
    const ix1 = Math.min(nx - 3, terrain.worldToX(cx + rimR + 0.5));
    const iz0 = Math.max(2, terrain.worldToZ(cz - rimR - 0.5));
    const iz1 = Math.min(nz - 3, terrain.worldToZ(cz + rimR + 0.5));
    const floorGy = Math.round(floorY * 4);
    const rimGy = Math.round(rimY * 4);
    for (let iz = iz0; iz <= iz1; iz++) {
      const wz = zMin + (iz + 0.5) * s;
      for (let ix = ix0; ix <= ix1; ix++) {
        const wx = xMin + (ix + 0.5) * s;
        const r = Math.hypot(wx - cx, wz - cz);
        if (r <= innerR) {
          setCell(ix, iz, floorGy, floorCol, PALETTE.POOL_WALL, MAT.TILE);
        } else if (r <= rimR) {
          setCell(ix, iz, rimGy, PALETTE.WHITE_WARM, PALETTE.ROCK_LIGHT, MAT.TILE);
        }
      }
    }
  };

  // 2. Carve 3 Mountain Waterfall Channels & Shallow Plunge Pools (§2.3, §11)
  const waterfalls = [
    { x: -35.0, zTop: -74, zBot: -44, w: 2.5 }, // West waterfall feeding Lazy River curtain
    { x: 0.0,   zTop: -76, zBot: -46, w: 3.2 }, // Central axial waterfall behind Wave Machine
    { x: 74.0,  zTop: -74, zBot: -47, w: 2.8 }, // East waterfall crossed by Family Raft Slide
  ];
  for (const wf of waterfalls) {
    const ix0 = terrain.worldToX(wf.x - wf.w - 1.25);
    const ix1 = terrain.worldToX(wf.x + wf.w + 1.25);
    const iz0 = terrain.worldToZ(wf.zTop);
    const iz1 = terrain.worldToZ(wf.zBot);
    for (let iz = iz0; iz <= iz1; iz++) {
      const wz = zMin + (iz + 0.5) * s;
      for (let ix = ix0; ix <= ix1; ix++) {
        const wx = xMin + (ix + 0.5) * s;
        const idx = iz * nx + ix;
        const dx = Math.abs(wx - wf.x);
        if (dx <= wf.w) {
          hGrid[idx] = Math.max(1, hGrid[idx] - 3);
          topCol[idx] = PALETTE.POOL_FLOOR_MID;
          wallCol[idx] = PALETTE.ROCK_WET;
          matGrid[idx] = MAT.ROCK;
        } else {
          topCol[idx] = PALETTE.ROCK_WET;
          wallCol[idx] = PALETTE.ROCK_DARK;
          matGrid[idx] = MAT.ROCK;
        }
      }
    }
    paintCirclePool(wf.x, wf.zBot + 1.5, wf.w + 1.8, wf.w + 2.8, -0.5, 0.5, PALETTE.POOL_FLOOR_SHALLOW);
  }

  // 3. Carve Park-Looping Lazy River & Outer Ring Walkway (§6, §2.4)
  const lazyRiverCurve = createLazyRiverCurve();
  const riverSamples = 640;
  for (let i = 0; i < riverSamples; i++) {
    const p = lazyRiverCurve.getPoint(i / riverSamples);
    const outerR = 7.25;
    const ix0 = Math.max(2, terrain.worldToX(p.x - outerR));
    const ix1 = Math.min(nx - 3, terrain.worldToX(p.x + outerR));
    const iz0 = Math.max(2, terrain.worldToZ(p.z - outerR));
    const iz1 = Math.min(nz - 3, terrain.worldToZ(p.z + outerR));
    for (let iz = iz0; iz <= iz1; iz++) {
      const wz = zMin + (iz + 0.5) * s;
      for (let ix = ix0; ix <= ix1; ix++) {
        const wx = xMin + (ix + 0.5) * s;
        const d = Math.hypot(wx - p.x, wz - p.z);
        const idx = iz * nx + ix;
        if (d <= 3.1) {
          // River channel bed
          hGrid[idx] = -3; // y = -0.75m
          topCol[idx] = d < 2.2 ? PALETTE.POOL_FLOOR_MID : PALETTE.POOL_FLOOR_SHALLOW;
          wallCol[idx] = PALETTE.POOL_WALL;
          matGrid[idx] = MAT.TILE;
        } else if (d <= 3.85 && hGrid[idx] < 2 && hGrid[idx] > -3) {
          hGrid[idx] = 2;
          topCol[idx] = PALETTE.WHITE_SOFT;
          wallCol[idx] = PALETTE.POOL_WALL;
          matGrid[idx] = MAT.TILE;
        } else if (d > 3.35 && d <= 6.8 && hGrid[idx] === 2) {
          // Ring River Walkway (环河步道) around outer/inner banks
          if (matGrid[idx] !== MAT.SAND) {
            topCol[idx] = d < 4.1 ? PALETTE.WHITE_SOFT : PALETTE.TILE_CREAM;
            wallCol[idx] = PALETTE.POOL_WALL;
            matGrid[idx] = MAT.TILE;
          }
        }
      }
    }
  }

  // 4. Carve All Functional Pools & Waterslide Splashdown Pools!
  // 4a. Kids Shallow Wading Pool on Front-Left elevated terrace (y_terrace = 2.0m -> floor = 1.5m)
  paintCirclePool(-98, 82, 18.5, 20.0, 1.5, 2.0, PALETTE.POOL_FLOOR_SHALLOW);
  // Central Plaza Ground Fountain shallow basin (y_terrace = 2.0m -> floor = 1.75m)
  paintCirclePool(0, 82, 8.0, 9.25, 1.75, 2.0, PALETTE.POOL_FLOOR_SHALLOW);

  // 4b. Mid-Left Activity Pool (§9)
  carveRectPool(-104, 2, -72, 28, -1.5, PALETTE.POOL_FLOOR_MID, 0.5);

  // 4c. Mid-Left 4-Tier Cascading Circular Hot Springs (§9: high -> low overlapping circular pools)
  paintCirclePool(-81, -13, 4.5, 5.5, 0.0, 0.75, PALETTE.POOL_FLOOR_SHALLOW);
  paintCirclePool(-92, -13, 4.8, 5.8, 0.25, 1.0, PALETTE.POOL_FLOOR_SHALLOW);
  paintCirclePool(-84, -22, 5.2, 6.2, 0.75, 1.5, PALETTE.POOL_FLOOR_SHALLOW);
  paintCirclePool(-95, -23, 4.8, 5.8, 1.25, 2.0, PALETTE.POOL_FLOOR_SHALLOW);

  // 4d. Mid-Right Water Coaster Splashdown Pool & Surf Simulator Catch Basin (§7.4)
  carveRectPool(88, 10, 108, 25, -1.25, PALETTE.POOL_FLOOR_MID, 0.5);
  carveRectPool(78, -22, 96, -4, -0.5, PALETTE.POOL_FLOOR_SHALLOW, 0.5);

  // 4e. Back-Row Waterslide Splashdown & Runout Pools (between Slide Mountain & Lazy River)
  // Extreme Zone (West): Halfpipe runout, Super Bowl plunge pool, Giant Funnel splash pool, Black Hole pool
  carveRectPool(-140, -54, -124, -45, -1.25, PALETTE.POOL_FLOOR_MID, 0.5);
  paintCirclePool(-106, -54, 7.5, 8.75, -2.0, 0.5, PALETTE.POOL_FLOOR_DEEP); // Deep plunge beneath Super Bowl
  carveRectPool(-82, -54, -64, -45, -1.25, PALETTE.POOL_FLOOR_MID, 0.5);     // Giant Funnel splash pool
  carveRectPool(-61, -54, -48, -45, -1.25, PALETTE.POOL_FLOOR_MID, 0.5);     // Black Hole splash pool

  // Central Sky Tower Splash & Hydro-Braking Pools
  carveRectPool(-34, -54, -18, -45, -1.25, PALETTE.POOL_FLOOR_MID, 0.5);     // Double Helix twin splash pool
  carveRectPool(-13.5, -62, -6.5, -44.5, -0.75, PALETTE.POOL_FLOOR_SHALLOW, 0.5); // Vertical Freefall braking lane
  carveRectPool(12, -54, 24, -45, -1.25, PALETTE.POOL_FLOOR_MID, 0.5);       // Transparent Loop splash pool
  carveRectPool(26.5, -54.5, 45.5, -44.5, -1.0, PALETTE.POOL_FLOOR_SHALLOW, 0.5); // 6-Lane Rainbow Racer wide finish pool

  // East Family Slide Zone Splash Lagoons
  carveRectPool(51, -54, 65, -45, -0.75, PALETTE.POOL_FLOOR_SHALLOW, 0.5);   // Hillside Short Wave Slides pool
  carveRectPool(68, -55, 94, -44.5, -1.0, PALETTE.POOL_FLOOR_SHALLOW, 0.5);  // Wide Family Mammoth Raft lagoon
  carveRectPool(98, -54, 114, -45, -1.0, PALETTE.POOL_FLOOR_MID, 0.5);       // Parent-Child Twin Tubes pool

  // 5. Build 3D Voxel Structures over the Lazy River: Crystal Tunnel, Waterfall Overhang, 5 Bridges, Docks, Arches, Cannons
  buildCrystalMountainTunnel(structBuilder);
  buildRiverBridgesAndFeatures(structBuilder, signage);

  const terrainGeo = terrain.buildGeometry();
  const waterGeo = buildWaterSurfaceGeometry(lazyRiverCurve);

  return {
    terrain,
    terrainGeo,
    waterGeo,
    lazyRiverCurve,
    waterfalls,
  };
}

function buildCrystalMountainTunnel(b) {
  // Tunnel spanning X in [-16, +16] over Lazy River at Z = -41 (§6 & §2.4)
  const zCenter = -41.0;
  for (let x = -16.0; x < 16.0; x += 1.0) {
    // Side rock abutments
    b.box(x + 0.5, 0.5, zCenter - 4.75, 1.0, 4.25, 1.75, PALETTE.ROCK_DARK, MAT.ROCK);
    b.box(x + 0.5, 0.5, zCenter + 4.75, 1.0, 4.25, 1.75, PALETTE.ROCK_DARK, MAT.ROCK);
    // Stepped voxel arch ceiling
    b.box(x + 0.5, 4.25, zCenter - 3.5, 1.0, 1.0, 1.5, PALETTE.ROCK, MAT.ROCK);
    b.box(x + 0.5, 4.25, zCenter + 3.5, 1.0, 1.0, 1.5, PALETTE.ROCK, MAT.ROCK);
    b.box(x + 0.5, 5.0, zCenter, 1.0, 1.25, 8.5, PALETTE.ROCK_LIGHT, MAT.ROCK);

    // Mountain Overpass Trail on top of the tunnel (Bridge #4 in §2.4!)
    b.box(x + 0.5, 6.25, zCenter, 1.0, 0.25, 5.0, PALETTE.WOOD_LIGHT, MAT.WOOD);
    if (Math.abs(x % 2) < 0.1) {
      b.box(x + 0.5, 6.5, zCenter + 2.25, 0.25, 1.0, 0.25, PALETTE.WOOD_DARK, MAT.WOOD);
      b.box(x + 0.5, 6.5, zCenter - 2.25, 0.25, 1.0, 0.25, PALETTE.WOOD_DARK, MAT.WOOD);
    }

    // Glowing crystals & colorful neon LED light strips inside tunnel walls (§6)
    if (Math.abs(x) < 14.5 && ((Math.round(x) + 16) % 3 === 0)) {
      const crystalColors = [PALETTE.NEON_CYAN, PALETTE.NEON_PINK, PALETTE.NEON_VIOLET, PALETTE.NEON_GOLD];
      const cCol = crystalColors[Math.abs(Math.round(x)) % crystalColors.length];
      // Jagged glowing voxel crystal clusters on both interior rock walls
      b.box(x + 0.25, 1.5, zCenter - 3.5, 0.5, 1.25, 0.5, cCol, MAT.EMISSIVE);
      b.box(x + 0.6, 1.25, zCenter - 3.25, 0.25, 0.75, 0.5, cCol, MAT.EMISSIVE);
      b.box(x + 0.5, 1.75, zCenter + 3.5, 0.5, 1.0, 0.5, crystalColors[(Math.abs(Math.round(x)) + 1) % 4], MAT.EMISSIVE);
    }
    // Continuous glowing ceiling neon strip
    b.box(x + 0.5, 4.75, zCenter - 1.5, 1.0, 0.25, 0.25, PALETTE.NEON_CYAN, MAT.EMISSIVE);
    b.box(x + 0.5, 4.75, zCenter + 1.5, 1.0, 0.25, 0.25, PALETTE.NEON_PINK, MAT.EMISSIVE);
  }
  // Overpass trail top handrail bars
  b.box(0, 7.25, zCenter + 2.25, 32, 0.125, 0.125, PALETTE.WHITE, MAT.MICRO, { micro: true });
  b.box(0, 7.25, zCenter - 2.25, 32, 0.125, 0.125, PALETTE.WHITE, MAT.MICRO, { micro: true });
  // Access stairs down from tunnel overpass trail to foothill path on both ends
  b.staircase(-16, 6.25, zCenter, -22, 0.5, zCenter + 4, 2.5, PALETTE.ROCK_LIGHT, PALETTE.WHITE, MAT.ROCK);
  b.staircase(16, 6.25, zCenter, 22, 0.5, zCenter + 4, 2.5, PALETTE.ROCK_LIGHT, PALETTE.WHITE, MAT.ROCK);

  // Rock Waterfall Curtain Ledge at X = -35, Z = -43.5 (§6: river passes behind waterfall curtain!)
  b.box(-35, 0.5, -45.5, 7.5, 5.25, 3.0, PALETTE.ROCK, MAT.ROCK);
  b.box(-35, 4.75, -43.25, 7.0, 1.0, 3.5, PALETTE.ROCK_LIGHT, MAT.ROCK);
}

function buildRiverBridgesAndFeatures(b) {
  // Bridge 1: Grand Central Boulevard Bridge at (0, 47) — wide white & sky-blue axial bridge (§2.4)
  for (let i = -6; i <= 6; i++) {
    const z = 47.0 + i * 0.85;
    const archH = Math.cos((i / 6.5) * Math.PI * 0.5) * 1.5;
    b.box(0, 0.75 + archH, z, 13.0, 0.5, 1.0, PALETTE.TILE_CREAM, MAT.TILE);
    b.box(-6.25, 1.25 + archH, z, 0.5, 1.0, 1.0, PALETTE.WHITE, MAT.PAINT);
    b.box(6.25, 1.25 + archH, z, 0.5, 1.0, 1.0, PALETTE.WHITE, MAT.PAINT);
    b.box(-6.25, 2.25 + archH, z, 0.5, 0.25, 1.0, PALETTE.SKY, MAT.PAINT);
    b.box(6.25, 2.25 + archH, z, 0.5, 0.25, 1.0, PALETTE.SKY, MAT.PAINT);
  }

  // Bridge 2: Timber Boardwalk Bridge at (-98, 47) — warm wood trestle bridge
  for (let i = -6; i <= 6; i++) {
    const z = 47.0 + i * 0.8;
    const h = Math.cos((i / 6.5) * Math.PI * 0.5) * 1.0;
    b.box(-98, 0.75 + h, z, 5.5, 0.25, 0.75, PALETTE.WOOD, MAT.WOOD);
    if (i % 2 === 0) {
      b.box(-100.5, 0.75 + h, z, 0.25, 1.25, 0.25, PALETTE.WOOD_DARK, MAT.WOOD);
      b.box(-95.5, 0.75 + h, z, 0.25, 1.25, 0.25, PALETTE.WOOD_DARK, MAT.WOOD);
    }
  }
  b.beam3D(-100.5, 1.75, 42.2, -100.5, 2.75, 47, 0.125, PALETTE.WOOD_LIGHT, MAT.WOOD, { micro: true });
  b.beam3D(-100.5, 2.75, 47, -100.5, 1.75, 51.8, 0.125, PALETTE.WOOD_LIGHT, MAT.WOOD, { micro: true });
  b.beam3D(-95.5, 1.75, 42.2, -95.5, 2.75, 47, 0.125, PALETTE.WOOD_LIGHT, MAT.WOOD, { micro: true });
  b.beam3D(-95.5, 2.75, 47, -95.5, 1.75, 51.8, 0.125, PALETTE.WOOD_LIGHT, MAT.WOOD, { micro: true });

  // Bridge 3: Pastel Stepped Arch Bridge at (+82, 47)
  for (let i = -7; i <= 7; i++) {
    const z = 47.0 + i * 0.75;
    const h = Math.cos((i / 7.5) * Math.PI * 0.5) * 2.0;
    b.box(82, 0.5 + h, z, 6.0, 0.5, 0.75, PALETTE.WHITE, MAT.PAINT);
    b.box(79.25, 1.0 + h, z, 0.5, 0.75, 0.75, PALETTE.SAKURA_SOFT, MAT.PAINT);
    b.box(84.75, 1.0 + h, z, 0.5, 0.75, 0.75, PALETTE.SAKURA_SOFT, MAT.PAINT);
  }

  // Bridge 5: West Lagoon Mint Footbridge at (-122, -14) across west Lazy River channel
  for (let i = -6; i <= 6; i++) {
    const x = -122.0 + i * 0.8;
    const h = Math.cos((i / 6.5) * Math.PI * 0.5) * 1.25;
    b.box(x, 0.75 + h, -14, 0.75, 0.25, 4.5, PALETTE.WHITE, MAT.PAINT);
    b.box(x, 1.0 + h, -16.1, 0.75, 0.75, 0.25, PALETTE.MINT, MAT.PAINT);
    b.box(x, 1.0 + h, -11.9, 0.75, 0.75, 0.25, PALETTE.MINT, MAT.PAINT);
  }

  // 3 Colorful Water Spray Arches over Lazy River at X = -68, -64, -60, Z = 47.5 (§6)
  const archCols = [PALETTE.SKY, PALETTE.LEMON, PALETTE.SAKURA];
  for (let a = 0; a < 3; a++) {
    const ax = -68 + a * 4.0;
    const col = archCols[a];
    for (let k = -8; k <= 8; k++) {
      const t = k / 8;
      const az = 47.5 + t * 4.0;
      const ay = 0.5 + Math.sqrt(Math.max(0, 1 - t * t)) * 3.75;
      b.box(ax, ay, az, 0.5, 0.5, 0.5, col, MAT.SLIDE);
    }
  }

  // 3 Shoreline Water Cannons along Lazy River at X = 44, 48, 52, Z = 43.2 (§6)
  for (let c = 0; c < 3; c++) {
    const cx = 44 + c * 4.0;
    b.steppedCylinder(cx, 0.5, 43.2, 0.5, 1.0, PALETTE.WHITE, MAT.PAINT);
    b.beam3D(cx, 1.5, 43.2, cx, 2.1, 44.3, 0.25, c % 2 === 0 ? PALETTE.LEMON : PALETTE.SKY, MAT.SLIDE);
  }

  // 2 Lazy River Entry/Exit Docks with Steps, Handrails & Tube Storage Racks (§6)
  for (const dx of [-44, 102]) {
    b.staircase(dx, 0.5, 43.0, dx, -0.5, 45.2, 3.0, PALETTE.TILE_AQUA, PALETTE.SKY, MAT.TILE);
    // Voxel Swim-Ring Rack beside dock
    b.box(dx - 3.5, 0.5, 42.2, 2.5, 0.25, 1.25, PALETTE.WHITE, MAT.PAINT);
    b.box(dx - 4.5, 0.75, 42.2, 0.25, 2.25, 0.25, PALETTE.SKY, MAT.PAINT);
    b.box(dx - 2.5, 0.75, 42.2, 0.25, 2.25, 0.25, PALETTE.SKY, MAT.PAINT);
    const ringColors = [PALETTE.LEMON, PALETTE.SAKURA, PALETTE.SKY, PALETTE.MINT];
    for (let sIdx = 0; sIdx < 4; sIdx++) {
      b.steppedCylinder(dx - 3.5, 0.75 + sIdx * 0.4, 42.2, 0.75, 0.25, ringColors[sIdx], MAT.SLIDE, { innerRadius: 0.35 });
    }
  }
}

/**
 * Builds the continuous transparent water surface geometry across all park pools, lazy river & ocean bay.
 */
function buildWaterSurfaceGeometry(lazyRiverCurve) {
  const pos = [];
  const depthAttr = [];
  const zoneAttr = [];
  const idx = [];
  let vCount = 0;

  const addWaterGrid = (x0, z0, x1, z1, yLevel, nx, nz, zoneId, depthFn) => {
    const base = vCount;
    const cols = nx + 1;
    for (let iz = 0; iz <= nz; iz++) {
      const z = z0 + (z1 - z0) * (iz / nz);
      for (let ix = 0; ix <= nx; ix++) {
        const x = x0 + (x1 - x0) * (ix / nx);
        const d = depthFn(x, z);
        pos.push(x, yLevel, z);
        depthAttr.push(Math.max(0.08, d));
        zoneAttr.push(zoneId);
        vCount++;
      }
    }
    for (let iz = 0; iz < nz; iz++) {
      for (let ix = 0; ix < nx; ix++) {
        const a = base + iz * cols + ix;
        const b = a + 1;
        const c = a + cols + 1;
        const d = a + cols;
        // Skip quads completely outside fan wave pool
        if (zoneId === 0) {
          const mx = x0 + (x1 - x0) * ((ix + 0.5) / nx);
          const mz = z0 + (z1 - z0) * ((iz + 0.5) / nz);
          const t = Math.max(0, Math.min(1, (mz + 28.0) / 43.5));
          if (Math.abs(mx) > 27.5 + t * 26.5) continue;
        }
        idx.push(a, d, c, a, c, b);
      }
    }
  };

  const addWaterDisc = (cx, cz, radius, yLevel, depthVal, zoneId, rings = 5, segs = 24) => {
    const centerIdx = vCount;
    pos.push(cx, yLevel, cz);
    depthAttr.push(depthVal);
    zoneAttr.push(zoneId);
    vCount++;

    for (let r = 1; r <= rings; r++) {
      const rad = (r / rings) * radius;
      const d = depthVal * (1.0 - 0.35 * (r / rings));
      for (let s = 0; s < segs; s++) {
        const ang = (s / segs) * Math.PI * 2;
        pos.push(cx + Math.cos(ang) * rad, yLevel, cz + Math.sin(ang) * rad);
        depthAttr.push(Math.max(0.12, d));
        zoneAttr.push(zoneId);
        vCount++;
      }
    }
    // Inner fan
    for (let s = 0; s < segs; s++) {
      const n = (s + 1) % segs;
      idx.push(centerIdx, centerIdx + 1 + n, centerIdx + 1 + s);
    }
    // Outer rings
    for (let r = 1; r < rings; r++) {
      const r0 = centerIdx + 1 + (r - 1) * segs;
      const r1 = centerIdx + 1 + r * segs;
      for (let s = 0; s < segs; s++) {
        const n = (s + 1) % segs;
        idx.push(r0 + s, r0 + n, r1 + n, r0 + s, r1 + n, r1 + s);
      }
    }
  };

  // 1. Super Wave Pool continuous finely subdivided surface (zone 0)
  addWaterGrid(-53, -28.2, 53, 17.5, 0.16, 72, 42, 0.0, (x, z) => {
    const wp = evalWavePoolAt(x, z);
    return wp ? Math.max(0.1, 0.16 - wp.floorY) : 0.12;
  });

  // 2. Closed-Loop Lazy River continuous ribbon mesh (zone 1)
  const riverSegs = 220;
  const riverCross = 5;
  const riverBase = vCount;
  for (let i = 0; i <= riverSegs; i++) {
    const u = (i % riverSegs) / riverSegs;
    const p = lazyRiverCurve.getPoint(u);
    const tan = lazyRiverCurve.getTangent(u);
    const nx = -tan.z;
    const nz = tan.x;
    for (let j = 0; j <= riverCross; j++) {
      const off = ((j / riverCross) - 0.5) * 6.4;
      const edgeFade = 1.0 - Math.abs((j / riverCross) - 0.5) * 1.4;
      pos.push(p.x + nx * off, 0.15, p.z + nz * off);
      depthAttr.push(0.45 + 0.45 * edgeFade);
      zoneAttr.push(1.0);
      vCount++;
    }
  }
  const rCols = riverCross + 1;
  for (let i = 0; i < riverSegs; i++) {
    for (let j = 0; j < riverCross; j++) {
      const a = riverBase + i * rCols + j;
      const b = a + 1;
      const c = a + rCols + 1;
      const d = a + rCols;
      idx.push(a, d, c, a, c, b);
    }
  }

  // 3. Activity Pool, Water Coaster Pool, Surf Catch Pool & All Back-Row Splashdown Pools (zone 2)
  addWaterGrid(-104.2, 1.8, -71.8, 28.2, 0.15, 16, 14, 2.0, () => 1.65);
  addWaterGrid(87.8, 9.8, 108.2, 25.2, 0.15, 10, 8, 2.0, () => 1.4);
  addWaterGrid(77.8, -22.2, 96.2, -3.8, 0.15, 8, 8, 2.0, () => 0.65);

  // Back-row splashdown pools
  addWaterGrid(-140.2, -54.2, -123.8, -44.8, 0.15, 8, 5, 2.0, () => 1.4);
  addWaterDisc(-106, -54, 7.6, 0.15, 2.15, 2.0);
  addWaterGrid(-82.2, -54.2, -63.8, -44.8, 0.15, 8, 5, 2.0, () => 1.4);
  addWaterGrid(-61.2, -54.2, -47.8, -44.8, 0.15, 7, 5, 2.0, () => 1.4);
  addWaterGrid(-34.2, -54.2, -17.8, -44.8, 0.15, 8, 5, 2.0, () => 1.4);
  addWaterGrid(-13.6, -62.2, -6.4, -44.4, 0.15, 4, 10, 2.0, () => 0.9);
  addWaterGrid(11.8, -54.2, 24.2, -44.8, 0.15, 6, 5, 2.0, () => 1.4);
  addWaterGrid(26.4, -54.6, 45.6, -44.4, 0.15, 10, 5, 2.0, () => 1.15);
  addWaterGrid(50.8, -54.2, 65.2, -44.8, 0.15, 7, 5, 2.0, () => 0.9);
  addWaterGrid(67.8, -55.2, 94.2, -44.4, 0.15, 12, 6, 2.0, () => 1.15);
  addWaterGrid(97.8, -54.2, 114.2, -44.8, 0.15, 8, 5, 2.0, () => 1.15);

  // Waterfall plunge pools
  addWaterDisc(-35, -42.5, 4.4, 0.15, 0.7, 2.0, 3, 16);
  addWaterDisc(0, -44.5, 5.0, 0.15, 0.7, 2.0, 3, 16);
  addWaterDisc(74, -45.5, 4.6, 0.15, 0.7, 2.0, 3, 16);

  // Kids Wading Pool & Plaza Fountain Basin on Front-Row Terrace (y_terrace = 2.0m!)
  addWaterDisc(-98, 82, 18.6, 1.88, 0.38, 2.0, 6, 32);
  addWaterDisc(0, 82, 8.1, 1.92, 0.25, 2.0, 4, 24);

  // 4. 4-Tier Cascading Circular Hot Springs (zone 3: warm turquoise elevated water discs!)
  addWaterDisc(-95, -23, 4.85, 1.86, 0.65, 3.0, 3, 20);
  addWaterDisc(-84, -22, 5.25, 1.36, 0.65, 3.0, 3, 20);
  addWaterDisc(-92, -13, 4.85, 0.86, 0.65, 3.0, 3, 20);
  addWaterDisc(-81, -13, 4.55, 0.61, 0.65, 3.0, 3, 20);

  // 5. Vast Exterior Ocean Bay wrapping behind (North, Z < -118) and to the right (East, X > +168) (§12)
  addWaterGrid(-460, -760, 780, -118, -0.35, 44, 28, 4.0, (x, z) => {
    const distShore = Math.max(0, -118 - z) + Math.max(0, x - 168) * 0.4;
    return 0.45 + Math.min(5.0, distShore * 0.035);
  });
  addWaterGrid(168, -118, 780, 360, -0.35, 26, 22, 4.0, (x) => {
    const distShore = Math.max(0, x - 168);
    return 0.45 + Math.min(5.0, distShore * 0.038);
  });

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aDepth', new THREE.Float32BufferAttribute(depthAttr, 1));
  geo.setAttribute('aZone', new THREE.Float32BufferAttribute(zoneAttr, 1));
  geo.setIndex(vCount > 65530 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  geo.computeBoundingSphere();
  return geo;
}
