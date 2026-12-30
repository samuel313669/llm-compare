import * as THREE from 'three';
import { PAL, palette } from '../voxel/palette.js';
import { VoxelSpace } from '../voxel/VoxelSpace.js';
import { buildMeshesFromVoxelSpace } from '../voxel/materials.js';
import { detRand } from '../voxel/prefabs.js';

// Closed clockwise Lazy River spline control points encircling the middle row
export const LAZY_RIVER_POINTS = [
  new THREE.Vector3(-124, -0.25, 54),
  new THREE.Vector3(-60, -0.25, 54),
  new THREE.Vector3(0, -0.25, 54),
  new THREE.Vector3(60, -0.25, 54),
  new THREE.Vector3(124, -0.25, 54),
  new THREE.Vector3(144, -0.25, 46),
  new THREE.Vector3(146, -0.25, 22),
  new THREE.Vector3(146, -0.25, -10),
  new THREE.Vector3(144, -0.25, -36),
  new THREE.Vector3(126, -0.25, -46),
  new THREE.Vector3(62, -0.25, -46),
  new THREE.Vector3(10, -0.25, -46),
  new THREE.Vector3(-40, -0.25, -46),
  new THREE.Vector3(-124, -0.25, -46),
  new THREE.Vector3(-144, -0.25, -36),
  new THREE.Vector3(-146, -0.25, -8),
  new THREE.Vector3(-146, -0.25, 24),
  new THREE.Vector3(-144, -0.25, 46),
];

export const lazyRiverCurve = new THREE.CatmullRomCurve3(LAZY_RIVER_POINTS, true, 'catmullrom', 0.35);

// Pre-bake 0.5m Lazy River channel/curb mask (0=dry, 1=curb, 2=water) for O(1) terrain carving!
const RIVER_GRID_MIN_X = -162;
const RIVER_GRID_MIN_Z = -62;
const RIVER_GRID_W = 648; // 324m / 0.5m
const RIVER_GRID_D = 264; // 132m / 0.5m
const riverCellMask = new Uint8Array(RIVER_GRID_W * RIVER_GRID_D);

(function bakeRiverMask() {
  const samples = 600;
  for (let s = 0; s < samples; s++) {
    const p = lazyRiverCurve.getPointAt(s / samples);
    const gx = Math.round((p.x - RIVER_GRID_MIN_X) * 2);
    const gz = Math.round((p.z - RIVER_GRID_MIN_Z) * 2);
    const rOuter = 13; // 6.5m
    for (let dz = -rOuter; dz <= rOuter; dz++) {
      const iz = gz + dz;
      if (iz < 0 || iz >= RIVER_GRID_D) continue;
      for (let dx = -rOuter; dx <= rOuter; dx++) {
        const ix = gx + dx;
        if (ix < 0 || ix >= RIVER_GRID_W) continue;
        const d = Math.hypot(dx * 0.5, dz * 0.5);
        const idx = iz * RIVER_GRID_W + ix;
        if (d <= 5.25) {
          riverCellMask[idx] = 2;
        } else if (d <= 6.25 && riverCellMask[idx] < 2) {
          riverCellMask[idx] = 1;
        }
      }
    }
  }
})();

export function getLazyRiverCellKind(wx, wz) {
  const ix = Math.round((wx - RIVER_GRID_MIN_X) * 2);
  const iz = Math.round((wz - RIVER_GRID_MIN_Z) * 2);
  if (ix < 0 || ix >= RIVER_GRID_W || iz < 0 || iz >= RIVER_GRID_D) return 0;
  return riverCellMask[iz * RIVER_GRID_W + ix];
}

// Analytical terrain & major structure clearance height at (x, z) for camera collision safety
export function getCameraMinGroundY(x, z) {
  let ground = 0.0;
  // Front row terrace
  if (z >= 62 && z <= 122 && Math.abs(x) <= 170) ground = 1.5;
  // Slide mountain back row
  if (z <= -58 && z >= -118 && Math.abs(x) <= 165) {
    const nz = (-58 - z) / 52; // 0 .. 1
    const nx = 1 - Math.min(1, Math.abs(x) / 160);
    const mHeight = Math.max(0, Math.min(16, (nz * 15 + nx * 5) - 2));
    ground = Math.max(ground, mHeight);
  }
  // Central Sky Tower footprint clearance
  if (Math.abs(x) < 12 && z < -82 && z > -108) ground = Math.max(ground, 16);
  return ground + 1.2;
}

// Fast 0.25m/0.5m 2D heightfield greedy mesher with stepped walls & wall-base AO
export function buildHeightfieldVoxelMesh(heights, pals, wCount, dCount, x0, z0, cellSize, materialSet, options = {}) {
  const {
    name = 'heightfield-terrain',
    castShadow = false,
    receiveShadow = true,
    baseFloorY = -2.5,
  } = options;

  const builders = {};
  const ensureBuilder = (group) => {
    if (!builders[group]) builders[group] = { pos: [], norm: [], col: [], idx: [], vCount: 0 };
    return builders[group];
  };

  // 1. Greedy merge top horizontal (+Y) faces where height and palette match
  const visited = new Uint8Array(wCount * dCount);
  for (let iz = 0; iz < dCount; iz++) {
    for (let ix = 0; ix < wCount; ) {
      const idx = iz * wCount + ix;
      const palId = pals[idx];
      if (visited[idx] || palId === 0) {
        ix++;
        continue;
      }
      const h = heights[idx];
      let w = 1;
      while (ix + w < wCount) {
        const nIdx = idx + w;
        if (visited[nIdx] || pals[nIdx] !== palId || heights[nIdx] !== h) break;
        w++;
      }
      let d = 1;
      outer: while (iz + d < dCount) {
        const rowOff = (iz + d) * wCount + ix;
        for (let k = 0; k < w; k++) {
          const nIdx = rowOff + k;
          if (visited[nIdx] || pals[nIdx] !== palId || heights[nIdx] !== h) break outer;
        }
        d++;
      }
      for (let lz = 0; lz < d; lz++) {
        visited.fill(1, (iz + lz) * wCount + ix, (iz + lz) * wCount + ix + w);
      }

      const entry = palette.get(palId);
      const b = ensureBuilder(entry.group);
      const vc = b.vCount;
      const wx0 = x0 + ix * cellSize;
      const wx1 = wx0 + w * cellSize;
      const wz0 = z0 + iz * cellSize;
      const wz1 = wz0 + d * cellSize;

      b.pos.push(wx0, h, wz0, wx0, h, wz1, wx1, h, wz1, wx1, h, wz0);
      for (let k = 0; k < 4; k++) {
        b.norm.push(0, 1, 0);
        b.col.push(entry.r, entry.g, entry.b);
      }
      b.idx.push(vc, vc + 1, vc + 2, vc, vc + 2, vc + 3);
      b.vCount += 4;
      ix += w;
    }
  }

  // 2. Emit stepped vertical wall quads wherever adjacent column is lower
  const pushWall = (palId, xA, zA, xB, zB, yTop, yBot, nx, nz) => {
    if (yTop <= yBot || palId === 0) return;
    const entry = palette.get(palId);
    const b = ensureBuilder(entry.group);
    const vc = b.vCount;
    b.pos.push(xA, yBot, zA, xB, yBot, zB, xB, yTop, zB, xA, yTop, zA);
    // Subtle anime wall shading + slight bottom AO
    b.norm.push(nx, 0, nz, nx, 0, nz, nx, 0, nz, nx, 0, nz);
    b.col.push(entry.r * 0.84, entry.g * 0.84, entry.b * 0.84);
    b.col.push(entry.r * 0.84, entry.g * 0.84, entry.b * 0.84);
    b.col.push(entry.r, entry.g, entry.b);
    b.col.push(entry.r, entry.g, entry.b);
    b.idx.push(vc, vc + 1, vc + 2, vc, vc + 2, vc + 3);
    b.vCount += 4;
  };

  for (let iz = 0; iz < dCount; iz++) {
    const wz0 = z0 + iz * cellSize;
    const wz1 = wz0 + cellSize;
    for (let ix = 0; ix < wCount; ix++) {
      const idx = iz * wCount + ix;
      const palId = pals[idx];
      if (palId === 0) continue;
      const h = heights[idx];
      const wx0 = x0 + ix * cellSize;
      const wx1 = wx0 + cellSize;

      const wallPal = (h >= 0.0) ? PAL.TILE_WHITE : palId;

      const hLeft = ix > 0 ? heights[idx - 1] : baseFloorY;
      if (h > hLeft) pushWall(h > 0.25 && hLeft < -0.1 ? wallPal : palId, wx0, wz0, wx0, wz1, h, hLeft, -1, 0);

      const hRight = ix + 1 < wCount ? heights[idx + 1] : baseFloorY;
      if (h > hRight) pushWall(h > 0.25 && hRight < -0.1 ? wallPal : palId, wx1, wz1, wx1, wz0, h, hRight, 1, 0);

      const hBack = iz > 0 ? heights[idx - wCount] : baseFloorY;
      if (h > hBack) pushWall(h > 0.25 && hBack < -0.1 ? wallPal : palId, wx1, wz0, wx0, wz0, h, hBack, 0, -1);

      const hFront = iz + 1 < dCount ? heights[idx + wCount] : baseFloorY;
      if (h > hFront) pushWall(h > 0.25 && hFront < -0.1 ? wallPal : palId, wx0, wz1, wx1, wz1, h, hFront, 0, 1);
    }
  }

  const group = new THREE.Group();
  group.name = name;
  for (const [matKey, b] of Object.entries(builders)) {
    if (b.vCount === 0) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.norm, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
    geo.setIndex(b.idx);
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, materialSet[matKey] || materialSet.paint);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    group.add(mesh);
  }
  return group;
}

// Build the unified park base terrain, paved walkways, pool basins, beaches & stepped shorelines at 0.25m resolution!
export function buildParkBaseTerrain(materialSet) {
  const cellSize = 0.25;
  const xMin = -168, xMax = 168;
  const zMin = -118, zMax = 118;
  const wCount = Math.round((xMax - xMin) / cellSize);
  const dCount = Math.round((zMax - zMin) / cellSize);

  const heights = new Float32Array(wCount * dCount);
  const pals = new Uint16Array(wCount * dCount);

  const sampleBaseCell = (wx, wz) => {
    // 1. Front Row (z >= 62): raised plaza/kids/dining terrace at y = +1.5m
    if (wz >= 62) {
      if (wx >= -140 && wx <= -72 && wz >= 66 && wz <= 106) {
        return { topY: 0.25, pal: PAL.TILE_AQUA_SHALLOW };
      }
      const fdx = wx;
      const fdz = wz - 88;
      const fd2 = fdx * fdx + fdz * fdz;
      if (fd2 <= 52.5625) {
        return { topY: 0.75, pal: PAL.TILE_AQUA_SHALLOW };
      }
      if (wz <= 66 && Math.abs(wx) <= 34) {
        const stepH = Math.ceil((wz - 60) * 0.25) * 0.25;
        return { topY: Math.max(0.0, Math.min(1.5, stepH)), pal: PAL.TILE_CREAM };
      }
      if (Math.abs(wx) <= 56 && wz >= 66) {
        if ((fd2 >= 115.5 && fd2 <= 175.5) || (fd2 >= 390 && fd2 <= 495)) {
          return { topY: 1.5, pal: PAL.TILE_SKY };
        }
        const wavePat = Math.sin(wx * 0.28) * 1.5 + 88;
        if (Math.abs(wz - wavePat) < 0.75 && Math.abs(wx) > 22) {
          return { topY: 1.5, pal: PAL.TILE_SKY_PALE };
        }
        return { topY: 1.5, pal: PAL.TILE_CREAM };
      }
      if (wx > 56) {
        if (wx > 152 || wz > 113) return { topY: 1.5, pal: PAL.GRASS_SUN };
        return { topY: 1.5, pal: ((Math.floor(wx) + Math.floor(wz)) & 1) === 0 ? PAL.TILE_CREAM : PAL.TILE_WHITE };
      }
      if (wx < -56) {
        if (wx < -152 || wz > 113) return { topY: 1.5, pal: PAL.GRASS_MID };
        return { topY: 1.5, pal: PAL.TILE_WHITE };
      }
    }

    // 2. Super Wave Pool & Sandy Beach (Mid-Center)
    if (wz >= -28.5 && wz <= 26.5) {
      const tW = (wz + 28) / 54;
      const clampedW = tW < 0 ? 0 : (tW > 1 ? 1 : tW);
      const halfW = 28 + 20 * clampedW;
      if (Math.abs(wx) <= halfW) {
        const depthRaw = -2.25 + 2.0 * clampedW;
        const depthSnap = Math.round(depthRaw * 4) * 0.25;
        const floorPal = depthSnap < -1.5 ? PAL.TILE_BLUE_DEEP : (depthSnap < -0.75 ? PAL.TILE_AQUA_MID : PAL.TILE_AQUA_SHALLOW);
        return { topY: depthSnap, pal: floorPal };
      }
      if (Math.abs(wx) <= halfW + 1.0) {
        return { topY: 0.25, pal: PAL.TILE_WHITE };
      }
    }
    if (wz > 26.5 && wz <= 46.5 && Math.abs(wx) <= 64) {
      if (wz < 29.0) {
        return { topY: wz < 28.0 ? 0.0 : 0.25, pal: PAL.SAND_WET };
      }
      const h = ((Math.floor(wx * 4) * 374761393 + Math.floor(wz * 4) * 668265263) >>> 0) & 255;
      return { topY: 0.25, pal: h > 184 ? PAL.SAND_MID : PAL.SAND_LIGHT };
    }

    // 3. Lazy River Carved Channel
    const riverKind = getLazyRiverCellKind(wx, wz);
    if (riverKind === 2) return { topY: -1.25, pal: PAL.TILE_AQUA_MID };
    if (riverKind === 1) return { topY: 0.25, pal: PAL.TILE_WHITE };

    // 4. Activity Pool (Mid-Left)
    if (wx >= -127 && wx <= -79 && wz >= -1 && wz <= 33) return { topY: -1.5, pal: PAL.TILE_AQUA_MID };
    // 5. Water Coaster Splash Pool (Mid-Right)
    if (wx >= 89 && wx <= 123 && wz >= -26 && wz <= -2) return { topY: -1.25, pal: PAL.TILE_AQUA_SHALLOW };
    // 6. Surf Simulator Pool (Mid-Right)
    if (wx >= 91 && wx <= 113 && wz >= 5 && wz <= 27) return { topY: -0.75, pal: PAL.TILE_AQUA_MID };

    // 7. Back-Row Slide Runout & Splash Pools
    if (wz >= -66 && wz <= -53.5) {
      if (Math.abs(wx) <= 28) return { topY: -1.25, pal: PAL.TILE_AQUA_SHALLOW };
      if (wx >= -124 && wx <= -68) return { topY: -1.25, pal: PAL.TILE_AQUA_SHALLOW };
      if (wx >= 70 && wx <= 118) return { topY: -1.25, pal: PAL.TILE_AQUA_SHALLOW };
    }

    if (Math.abs(wx) > 154 || wz < -112) return { topY: 0.0, pal: PAL.GRASS_SUN };
    if (Math.abs(wx) > 134 || wz > 46 || wz < -38) return { topY: 0.0, pal: PAL.TILE_CREAM };
    if (wz <= -51 && wz >= -70) return { topY: 0.0, pal: PAL.TILE_WHITE };

    return { topY: 0.0, pal: (Math.abs(wx) < 70 || (wx > 70 && wx < 134) || (wx < -70 && wx > -134)) ? PAL.TILE_CREAM : PAL.GRASS_MID };
  };

  for (let iz = 0; iz < dCount; iz++) {
    const wz = zMin + (iz + 0.5) * cellSize;
    for (let ix = 0; ix < wCount; ix++) {
      const wx = xMin + (ix + 0.5) * cellSize;
      const cell = sampleBaseCell(wx, wz);
      const idx = iz * wCount + ix;
      heights[idx] = cell.topY;
      pals[idx] = cell.pal;
    }
  }

  return buildHeightfieldVoxelMesh(heights, pals, wCount, dCount, xMin, zMin, cellSize, materialSet, {
    name: 'park-base-terrain',
    castShadow: false,
    receiveShadow: true,
    baseFloorY: -2.5,
  });
}
