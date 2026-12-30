// Chunked procedural voxel world generator, AO face-culled mesh builder, and live edit API.

function createWorld({ THREE, textures, seed = 20261219 } = {}) {
  const CHUNKS_X = Math.ceil(WORLD_SIZE_X / CHUNK_SIZE);
  const CHUNKS_Z = Math.ceil(WORLD_SIZE_Z / CHUNK_SIZE);
  const RENDER_GROUPS = ['opaque', 'cutout', 'emissive', 'glass', 'water'];
  const AO_CURVE = [0.56, 0.71, 0.86, 1.0];
  const WATER_SURFACE_HEIGHT = 0.875;

  // Exact CCW outward winding: (v1 - v0) x (v2 - v0) === normal
  // Side face UVs keep vy=1 at v1 (canvas top) so grass_side overhangs downward.
  const FACES = [
    {
      key: 'px',
      normal: [1, 0, 0],
      shade: 0.94,
      corners: [
        [1, 0, 1],
        [1, 0, 0],
        [1, 1, 0],
        [1, 1, 1],
      ],
      uvCoords: [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ],
    },
    {
      key: 'nx',
      normal: [-1, 0, 0],
      shade: 0.94,
      corners: [
        [0, 0, 0],
        [0, 0, 1],
        [0, 1, 1],
        [0, 1, 0],
      ],
      uvCoords: [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ],
    },
    {
      key: 'py',
      normal: [0, 1, 0],
      shade: 1.0,
      corners: [
        [0, 1, 1],
        [1, 1, 1],
        [1, 1, 0],
        [0, 1, 0],
      ],
      uvCoords: [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ],
    },
    {
      key: 'ny',
      normal: [0, -1, 0],
      shade: 0.76,
      corners: [
        [0, 0, 0],
        [1, 0, 0],
        [1, 0, 1],
        [0, 0, 1],
      ],
      uvCoords: [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ],
    },
    {
      key: 'pz',
      normal: [0, 0, 1],
      shade: 0.9,
      corners: [
        [0, 0, 1],
        [1, 0, 1],
        [1, 1, 1],
        [0, 1, 1],
      ],
      uvCoords: [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ],
    },
    {
      key: 'nz',
      normal: [0, 0, -1],
      shade: 0.9,
      corners: [
        [1, 0, 0],
        [0, 0, 0],
        [0, 1, 0],
        [1, 1, 0],
      ],
      uvCoords: [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ],
    },
  ];

  const data = new Uint8Array(WORLD_SIZE_X * WORLD_SIZE_Y * WORLD_SIZE_Z);
  const heightMap = new Int16Array(WORLD_SIZE_X * WORLD_SIZE_Z);
  const glowstoneKeys = new Set();
  const dirtyChunks = new Set();

  const rootGroup = new THREE.Group();
  rootGroup.name = 'world';

  const chunks = [];
  for (let cz = 0; cz < CHUNKS_Z; cz++) {
    for (let cx = 0; cx < CHUNKS_X; cx++) {
      const group = new THREE.Group();
      group.name = `chunk_${cx}_${cz}`;
      group.position.set(cx * CHUNK_SIZE, 0, cz * CHUNK_SIZE);
      rootGroup.add(group);
      chunks.push({
        cx,
        cz,
        group,
        meshes: {
          opaque: null,
          cutout: null,
          emissive: null,
          glass: null,
          water: null,
        },
        triangles: 0,
      });
    }
  }

  let currentSeed = seed >>> 0;
  let treeCount = 0;
  let chunkRebuilds = 0;
  let minTerrainY = 0;
  let maxTerrainY = 0;
  let spawnPoint = {
    x: WORLD_SIZE_X * 0.5,
    y: SEA_LEVEL + 3,
    z: WORLD_SIZE_Z * 0.5,
    yaw: 0,
    pitch: -0.18,
  };

  function mulberry32(s) {
    let t = s >>> 0;
    return function next() {
      t += 0x6d2b79f5;
      let x = Math.imul(t ^ (t >>> 15), t | 1);
      x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function fadeQuintic(t) {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  function createValueNoise2D(rng) {
    const perm = new Uint8Array(256);
    const vals = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      perm[i] = i;
      vals[i] = rng();
    }
    for (let i = 255; i > 0; i--) {
      const j = (rng() * (i + 1)) | 0;
      const tmp = perm[i];
      perm[i] = perm[j];
      perm[j] = tmp;
    }

    function hash2(ix, iz) {
      const hx = perm[ix & 255];
      return vals[perm[(hx + (iz & 255)) & 255]];
    }

    return function noise(x, z) {
      const x0 = Math.floor(x);
      const z0 = Math.floor(z);
      const tx = fadeQuintic(x - x0);
      const tz = fadeQuintic(z - z0);

      const v00 = hash2(x0, z0);
      const v10 = hash2(x0 + 1, z0);
      const v01 = hash2(x0, z0 + 1);
      const v11 = hash2(x0 + 1, z0 + 1);

      const nx0 = v00 + (v10 - v00) * tx;
      const nx1 = v01 + (v11 - v01) * tx;
      return nx0 + (nx1 - nx0) * tz;
    };
  }

  function createFbm2D(noiseFn, octaves) {
    return function fbm(x, z) {
      let sum = 0;
      let amp = 0.5;
      let freq = 1.0;
      let norm = 0;
      for (let i = 0; i < octaves; i++) {
        sum += noiseFn(x * freq, z * freq) * amp;
        norm += amp;
        amp *= 0.5;
        freq *= 2.02;
      }
      return sum / norm;
    };
  }

  function voxelIndex(x, y, z) {
    return (y * WORLD_SIZE_Z + z) * WORLD_SIZE_X + x;
  }

  function colIndex(x, z) {
    return z * WORLD_SIZE_X + x;
  }

  function inBounds(x, y, z) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const iz = Math.floor(z);
    return (
      ix >= 0 &&
      ix < WORLD_SIZE_X &&
      iy >= 0 &&
      iy < WORLD_SIZE_Y &&
      iz >= 0 &&
      iz < WORLD_SIZE_Z
    );
  }

  function getBlockFast(ix, iy, iz) {
    if (
      ix < 0 ||
      ix >= WORLD_SIZE_X ||
      iy < 0 ||
      iy >= WORLD_SIZE_Y ||
      iz < 0 ||
      iz >= WORLD_SIZE_Z
    ) {
      return BLOCK.AIR;
    }
    return data[(iy * WORLD_SIZE_Z + iz) * WORLD_SIZE_X + ix];
  }

  function getBlock(x, y, z) {
    return getBlockFast(Math.floor(x), Math.floor(y), Math.floor(z));
  }

  function setBlockRaw(ix, iy, iz, id) {
    if (
      ix < 0 ||
      ix >= WORLD_SIZE_X ||
      iy < 0 ||
      iy >= WORLD_SIZE_Y ||
      iz < 0 ||
      iz >= WORLD_SIZE_Z
    ) {
      return false;
    }
    const idx = voxelIndex(ix, iy, iz);
    const prev = data[idx];
    if (prev === id) return false;
    data[idx] = id;
    if (prev === BLOCK.GLOWSTONE) glowstoneKeys.delete(idx);
    if (id === BLOCK.GLOWSTONE) glowstoneKeys.add(idx);
    return true;
  }

  function markChunkDirty(cx, cz) {
    if (cx < 0 || cx >= CHUNKS_X || cz < 0 || cz >= CHUNKS_Z) return;
    dirtyChunks.add(cz * CHUNKS_X + cx);
  }

  function setBlock(x, y, z, blockId) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const iz = Math.floor(z);
    if (
      ix < 0 ||
      ix >= WORLD_SIZE_X ||
      iy < 0 ||
      iy >= WORLD_SIZE_Y ||
      iz < 0 ||
      iz >= WORLD_SIZE_Z
    ) {
      return false;
    }
    if (!BLOCK_DEFS[blockId]) return false;

    const idx = voxelIndex(ix, iy, iz);
    const prev = data[idx];
    if (prev === blockId) return false;

    data[idx] = blockId;
    if (prev === BLOCK.GLOWSTONE) glowstoneKeys.delete(idx);
    if (blockId === BLOCK.GLOWSTONE) glowstoneKeys.add(idx);

    const cx = Math.floor(ix / CHUNK_SIZE);
    const cz = Math.floor(iz / CHUNK_SIZE);
    const lx = ix - cx * CHUNK_SIZE;
    const lz = iz - cz * CHUNK_SIZE;

    markChunkDirty(cx, cz);
    if (lx === 0) markChunkDirty(cx - 1, cz);
    if (lx === CHUNK_SIZE - 1) markChunkDirty(cx + 1, cz);
    if (lz === 0) markChunkDirty(cx, cz - 1);
    if (lz === CHUNK_SIZE - 1) markChunkDirty(cx, cz + 1);
    return true;
  }

  function getTopSolidY(x, z) {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    if (ix < 0 || ix >= WORLD_SIZE_X || iz < 0 || iz >= WORLD_SIZE_Z) return -1;
    for (let y = WORLD_SIZE_Y - 1; y >= 0; y--) {
      if (isSolidBlock(data[voxelIndex(ix, y, iz)])) return y;
    }
    return -1;
  }

  function getHeightAt(x, z) {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    if (ix < 0 || ix >= WORLD_SIZE_X || iz < 0 || iz >= WORLD_SIZE_Z) return -1;
    return heightMap[colIndex(ix, iz)];
  }

  function getGlowstonePositions() {
    const out = [];
    glowstoneKeys.forEach((idx) => {
      const x = idx % WORLD_SIZE_X;
      const tmp = (idx - x) / WORLD_SIZE_X;
      const z = tmp % WORLD_SIZE_Z;
      const y = (tmp - z) / WORLD_SIZE_Z;
      out.push({ x, y, z });
    });
    return out;
  }

  function getSpawnPoint() {
    return {
      x: spawnPoint.x,
      y: spawnPoint.y,
      z: spawnPoint.z,
      yaw: spawnPoint.yaw,
      pitch: spawnPoint.pitch,
    };
  }

  function distToSegment2D(px, pz, ax, az, bx, bz) {
    const vx = bx - ax;
    const vz = bz - az;
    const lenSq = vx * vx + vz * vz;
    if (lenSq < 1e-6) return Math.hypot(px - ax, pz - az);
    const t = clamp(((px - ax) * vx + (pz - az) * vz) / lenSq, 0, 1);
    return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
  }

  function getLocalSlope(x, z) {
    const h0 = heightMap[colIndex(x, z)];
    let maxDiff = 0;
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (let i = 0; i < dirs.length; i++) {
      const nx = x + dirs[i][0];
      const nz = z + dirs[i][1];
      if (nx < 0 || nx >= WORLD_SIZE_X || nz < 0 || nz >= WORLD_SIZE_Z) continue;
      const d = Math.abs(heightMap[colIndex(nx, nz)] - h0);
      if (d > maxDiff) maxDiff = d;
    }
    return maxDiff;
  }

  function reserveRect(reserved, x0, z0, x1, z1, pad) {
    const loX = Math.max(0, x0 - pad);
    const hiX = Math.min(WORLD_SIZE_X - 1, x1 + pad);
    const loZ = Math.max(0, z0 - pad);
    const hiZ = Math.min(WORLD_SIZE_Z - 1, z1 + pad);
    for (let z = loZ; z <= hiZ; z++) {
      for (let x = loX; x <= hiX; x++) {
        reserved[colIndex(x, z)] = 1;
      }
    }
  }

  function buildLakesideDock(lakeX, lakeZ, reserved) {
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    const deckY = SEA_LEVEL + 1;
    const dockLen = 4; // extends steps 1..4 into water from step 0 shore tie-in

    function evaluateAnchor(ax, az, dx, dz, strictLand) {
      const px = -dz;
      const pz = dx;
      const maxX = ax + Math.max(0, dx * dockLen) + Math.abs(px);
      const minX = ax + Math.min(0, dx * dockLen) - Math.abs(px);
      const maxZ = az + Math.max(0, dz * dockLen) + Math.abs(pz);
      const minZ = az + Math.min(0, dz * dockLen) - Math.abs(pz);
      if (minX < 3 || maxX >= WORLD_SIZE_X - 3 || minZ < 3 || maxZ >= WORLD_SIZE_Z - 3) {
        return -Infinity;
      }

      // Land approach directly behind anchor must be dry and comfortable to step onto
      const backX = ax - dx;
      const backZ = az - dz;
      const hAnchor = heightMap[colIndex(ax, az)];
      const hBack = heightMap[colIndex(backX, backZ)];
      if (strictLand) {
        if (hAnchor !== deckY || hBack < deckY || hBack > deckY + 1) return -Infinity;
      } else {
        if (hAnchor < deckY || hAnchor > deckY + 2 || hBack < deckY || hBack > deckY + 2) {
          return -Infinity;
        }
      }

      // Shore edge across 3-wide deck must touch land on step 0 and water on steps 1..dockLen
      let waterSum = 0;
      for (let w = -1; w <= 1; w++) {
        const s0x = ax + px * w;
        const s0z = az + pz * w;
        const hs0 = heightMap[colIndex(s0x, s0z)];
        if (strictLand && (hs0 < SEA_LEVEL || hs0 > deckY + 1)) return -Infinity;
        if (!strictLand && hs0 > deckY + 2) return -Infinity;

        for (let step = 1; step <= dockLen; step++) {
          const wx = ax + dx * step + px * w;
          const wz = az + dz * step + pz * w;
          const hw = heightMap[colIndex(wx, wz)];
          if (hw > SEA_LEVEL) return -Infinity;
          waterSum += SEA_LEVEL - hw;
        }
      }

      // Prefer shoreline facing toward the lake center and slightly readable from SW panorama
      const tipX = ax + dx * dockLen;
      const tipZ = az + dz * dockLen;
      const distTipLake = Math.hypot(tipX - lakeX, tipZ - lakeZ);
      const distAnchorLake = Math.hypot(ax - lakeX, az - lakeZ);
      const inwardBonus = distAnchorLake - distTipLake;

      // Favor western/southern shores slightly so panoramic camera (5,24,48) showcases dock
      const viewBonus = (WORLD_SIZE_X * 0.5 - ax) * 0.14 + (az - WORLD_SIZE_Z * 0.45) * 0.14;
      return inwardBonus * 2.5 + waterSum * 0.35 + viewBonus - Math.abs(hAnchor - deckY) * 3.0;
    }

    let best = null;
    for (let pass = 0; pass < 2 && !best; pass++) {
      const strictLand = pass === 0;
      let bestScore = -Infinity;
      for (let az = 5; az < WORLD_SIZE_Z - 5; az++) {
        for (let ax = 5; ax < WORLD_SIZE_X - 5; ax++) {
          for (let d = 0; d < dirs.length; d++) {
            const dx = dirs[d][0];
            const dz = dirs[d][1];
            const score = evaluateAnchor(ax, az, dx, dz, strictLand);
            if (score > bestScore) {
              bestScore = score;
              best = { ax, az, dx, dz, px: -dz, pz: dx };
            }
          }
        }
      }
    }

    if (!best) return null;

    const { ax, az, dx, dz, px, pz } = best;

    let minDockX = WORLD_SIZE_X;
    let maxDockX = 0;
    let minDockZ = WORLD_SIZE_Z;
    let maxDockZ = 0;

    // Deck walkway (3 wide x 5 long including step 0 shore tie-in)
    for (let step = 0; step <= dockLen; step++) {
      for (let w = -1; w <= 1; w++) {
        const bx = ax + dx * step + px * w;
        const bz = az + dz * step + pz * w;
        minDockX = Math.min(minDockX, bx);
        maxDockX = Math.max(maxDockX, bx);
        minDockZ = Math.min(minDockZ, bz);
        maxDockZ = Math.max(maxDockZ, bz);

        setBlockRaw(bx, deckY, bz, BLOCK.PLANKS);
        for (let cy = deckY + 1; cy <= deckY + 3; cy++) {
          setBlockRaw(bx, cy, bz, BLOCK.AIR);
        }
        if (step === 0) {
          // Ensure solid support directly under the shore tie-in
          for (let sy = deckY - 1; sy >= 1; sy--) {
            if (isSolidBlock(getBlockFast(bx, sy, bz))) break;
            setBlockRaw(bx, sy, bz, BLOCK.DIRT);
          }
        }
      }
    }

    // Timber pilings at step 1 and step 4 corners + 2 warm glowstone lanterns at the outer corners
    const postSpecs = [
      { step: 1, w: -1, lantern: false },
      { step: 1, w: 1, lantern: false },
      { step: dockLen, w: -1, lantern: true },
      { step: dockLen, w: 1, lantern: true },
    ];
    for (let i = 0; i < postSpecs.length; i++) {
      const ps = postSpecs[i];
      const bx = ax + dx * ps.step + px * ps.w;
      const bz = az + dz * ps.step + pz * ps.w;
      for (let sy = deckY; sy >= 1; sy--) {
        if (sy < deckY && isSolidBlock(getBlockFast(bx, sy, bz))) break;
        setBlockRaw(bx, sy, bz, BLOCK.LOG);
      }
      if (ps.lantern) {
        setBlockRaw(bx, deckY + 1, bz, BLOCK.LOG);
        setBlockRaw(bx, deckY + 2, bz, BLOCK.GLOWSTONE);
      }
    }

    reserveRect(reserved, minDockX, minDockZ, maxDockX, maxDockZ, 2);

    return {
      centerX: ax + dx * (dockLen * 0.65) + 0.5,
      centerZ: az + dz * (dockLen * 0.65) + 0.5,
      anchorX: ax + 0.5,
      anchorZ: az + 0.5,
    };
  }

  function findSpawnPoint(lakeX, lakeZ, dockInfo) {
    const targetX = dockInfo ? lakeX * 0.68 + dockInfo.centerX * 0.32 : lakeX;
    const targetZ = dockInfo ? lakeZ * 0.68 + dockInfo.centerZ * 0.32 : lakeZ;

    let bestX = -1;
    let bestZ = -1;
    let bestScore = -Infinity;

    for (let z = 5; z < WORLD_SIZE_Z - 5; z++) {
      for (let x = 5; x < WORLD_SIZE_X - 5; x++) {
        const h = heightMap[colIndex(x, z)];
        if (h < SEA_LEVEL + 1) continue;
        if (getBlockFast(x, h, z) !== BLOCK.GRASS) continue;
        if (getBlockFast(x, h + 1, z) !== BLOCK.AIR || getBlockFast(x, h + 2, z) !== BLOCK.AIR) {
          continue;
        }
        const slope = getLocalSlope(x, z);
        if (slope > 1) continue;

        const distLake = Math.hypot(x + 0.5 - lakeX, z + 0.5 - lakeZ);
        if (distLake < 11.5 || distLake > 19.5) continue;

        const elevIdeal = SEA_LEVEL + 3.5;
        const elevScore = -Math.abs(h - elevIdeal) * 1.6;
        const distScore = -Math.abs(distLake - 14.5) * 0.9;
        const slopeScore = slope === 0 ? 1.5 : 0;
        // Gently favor SW overlook so initial player view frames lake & far hills
        const sideScore =
          (x < lakeX ? 1.2 : -0.4) + (z > lakeZ ? 1.2 : -0.4);
        const dockBonus = dockInfo
          ? -Math.abs(Math.hypot(x + 0.5 - dockInfo.centerX, z + 0.5 - dockInfo.centerZ) - 13) * 0.15
          : 0;

        const score = elevScore + distScore + slopeScore + sideScore + dockBonus;
        if (score > bestScore) {
          bestScore = score;
          bestX = x;
          bestZ = z;
        }
      }
    }

    // Relaxed fallback if strict search misses on unusual seeds
    if (bestX < 0) {
      let fallbackScore = -Infinity;
      for (let z = 3; z < WORLD_SIZE_Z - 3; z++) {
        for (let x = 3; x < WORLD_SIZE_X - 3; x++) {
          const h = heightMap[colIndex(x, z)];
          if (h < SEA_LEVEL + 1) continue;
          if (getBlockFast(x, h, z) !== BLOCK.GRASS) continue;
          const distLake = Math.hypot(x + 0.5 - lakeX, z + 0.5 - lakeZ);
          const score = -Math.abs(distLake - 14) - getLocalSlope(x, z);
          if (score > fallbackScore) {
            fallbackScore = score;
            bestX = x;
            bestZ = z;
          }
        }
      }
    }

    if (bestX < 0) {
      bestX = Math.floor(WORLD_SIZE_X * 0.28);
      bestZ = Math.floor(WORLD_SIZE_Z * 0.72);
    }

    const sx = bestX + 0.5;
    const sz = bestZ + 0.5;
    const sy = Math.max(SEA_LEVEL + 2, heightMap[colIndex(bestX, bestZ)] + 1);
    const yaw = Math.atan2(-(targetX - sx), -(targetZ - sz));
    return {
      x: sx,
      y: sy,
      z: sz,
      yaw,
      pitch: -0.18,
      targetX,
      targetZ,
    };
  }

  function placeBoulderClusters(rng, spawn, reserved) {
    const targetClusters = 3 + ((rng() * 3) | 0); // 3-5 clusters
    const candidates = [];
    for (let z = 4; z < WORLD_SIZE_Z - 4; z++) {
      for (let x = 4; x < WORLD_SIZE_X - 4; x++) {
        const h = heightMap[colIndex(x, z)];
        if (h < SEA_LEVEL + 2) continue;
        if (reserved[colIndex(x, z)]) continue;
        if (getBlockFast(x, h, z) !== BLOCK.GRASS) continue;
        if (Math.hypot(x + 0.5 - spawn.x, z + 0.5 - spawn.z) < 5.5) continue;
        const corridorDist = distToSegment2D(
          x + 0.5,
          z + 0.5,
          spawn.x,
          spawn.z,
          spawn.targetX,
          spawn.targetZ
        );
        if (corridorDist < 3.5) continue;
        candidates.push({ x, z });
      }
    }

    // Shuffle deterministically
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = (rng() * (i + 1)) | 0;
      const tmp = candidates[i];
      candidates[i] = candidates[j];
      candidates[j] = tmp;
    }

    const placed = [];
    for (let i = 0; i < candidates.length && placed.length < targetClusters; i++) {
      const c = candidates[i];
      let tooClose = false;
      for (let p = 0; p < placed.length; p++) {
        if (Math.hypot(c.x - placed[p].x, c.z - placed[p].z) < 8.5) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      const baseH = heightMap[colIndex(c.x, c.z)];
      const footprint = [
        [0, 0, true],
        [1, 0, rng() < 0.85],
        [0, 1, rng() < 0.8],
        [-1, 0, rng() < 0.55],
        [0, -1, rng() < 0.5],
        [1, 1, rng() < 0.4],
      ];

      for (let k = 0; k < footprint.length; k++) {
        if (!footprint[k][2]) continue;
        const bx = c.x + footprint[k][0];
        const bz = c.z + footprint[k][1];
        if (bx < 2 || bx >= WORLD_SIZE_X - 2 || bz < 2 || bz >= WORLD_SIZE_Z - 2) continue;
        if (reserved[colIndex(bx, bz)]) continue;
        const bh = heightMap[colIndex(bx, bz)];
        if (bh <= SEA_LEVEL) continue;
        // Seat boulder block directly onto local ground with no floating gap
        setBlockRaw(bx, bh, bz, BLOCK.COBBLESTONE);
        if (k === 0 || (k <= 2 && rng() < 0.55)) {
          const topY = Math.max(bh + 1, baseH + 1);
          if (topY - bh <= 2) {
            for (let fy = bh + 1; fy <= topY; fy++) {
              setBlockRaw(bx, fy, bz, BLOCK.COBBLESTONE);
            }
          }
        }
      }

      reserveRect(reserved, c.x - 1, c.z - 1, c.x + 1, c.z + 1, 1);
      placed.push(c);
    }
  }

  function placeTree(tx, tz, trunkH, rng) {
    const h = heightMap[colIndex(tx, tz)];
    if (h + trunkH + 2 >= WORLD_SIZE_Y) return false;

    // Classic Minecraft oak: dirt base, 4-6 log trunk, rounded 5x5 -> 3x3 -> '+' canopy
    setBlockRaw(tx, h, tz, BLOCK.DIRT);
    for (let dy = 1; dy <= trunkH; dy++) {
      setBlockRaw(tx, h + dy, tz, BLOCK.LOG);
    }

    const topY = h + trunkH;
    // Lower 2 layers: 5x5 with rounded corners
    for (let dy = -2; dy <= -1; dy++) {
      const ly = topY + dy;
      for (let oz = -2; oz <= 2; oz++) {
        for (let ox = -2; ox <= 2; ox++) {
          if (Math.abs(ox) === 2 && Math.abs(oz) === 2) {
            if (dy === -1 || rng() < 0.78) continue;
          }
          const lx = tx + ox;
          const lz = tz + oz;
          if (getBlockFast(lx, ly, lz) === BLOCK.AIR) {
            setBlockRaw(lx, ly, lz, BLOCK.LEAVES);
          }
        }
      }
    }

    // Upper-mid layer: 3x3 slightly rounded
    for (let oz = -1; oz <= 1; oz++) {
      for (let ox = -1; ox <= 1; ox++) {
        if (Math.abs(ox) === 1 && Math.abs(oz) === 1 && rng() < 0.35) continue;
        const lx = tx + ox;
        const lz = tz + oz;
        if (getBlockFast(lx, topY, lz) === BLOCK.AIR) {
          setBlockRaw(lx, topY, lz, BLOCK.LEAVES);
        }
      }
    }

    // Crown cap: classic '+' shape
    const cap = [
      [0, 0],
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (let i = 0; i < cap.length; i++) {
      const lx = tx + cap[i][0];
      const lz = tz + cap[i][1];
      if (getBlockFast(lx, topY + 1, lz) === BLOCK.AIR) {
        setBlockRaw(lx, topY + 1, lz, BLOCK.LEAVES);
      }
    }
    return true;
  }

  function placeTrees(rng, spawn, reserved) {
    const targetCount = 17 + ((rng() * 6) | 0); // 17-22 trees (strictly within 14-24)
    const candidates = [];

    for (let z = 3; z < WORLD_SIZE_Z - 3; z++) {
      for (let x = 3; x < WORLD_SIZE_X - 3; x++) {
        const h = heightMap[colIndex(x, z)];
        if (h <= SEA_LEVEL) continue;
        if (reserved[colIndex(x, z)]) continue;
        if (getBlockFast(x, h, z) !== BLOCK.GRASS) continue;
        if (getLocalSlope(x, z) > 1) continue;
        if (Math.hypot(x + 0.5 - spawn.x, z + 0.5 - spawn.z) < 4.5) continue;

        const corridorDist = distToSegment2D(
          x + 0.5,
          z + 0.5,
          spawn.x,
          spawn.z,
          spawn.targetX,
          spawn.targetZ
        );
        if (corridorDist < 3.6) continue;

        candidates.push({ x, z });
      }
    }

    // Shuffle deterministically for even natural forest distribution
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = (rng() * (i + 1)) | 0;
      const tmp = candidates[i];
      candidates[i] = candidates[j];
      candidates[j] = tmp;
    }

    const placed = [];
    const minSpacingPasses = [6.2, 5.0];

    for (let p = 0; p < minSpacingPasses.length && placed.length < targetCount; p++) {
      const minSq = minSpacingPasses[p] * minSpacingPasses[p];
      for (let i = 0; i < candidates.length && placed.length < targetCount; i++) {
        const c = candidates[i];
        let blocked = false;
        for (let k = 0; k < placed.length; k++) {
          const dx = c.x - placed[k].x;
          const dz = c.z - placed[k].z;
          if (dx * dx + dz * dz < minSq) {
            blocked = true;
            break;
          }
        }
        if (blocked) continue;

        const trunkH = 4 + ((rng() * 3) | 0); // 4-6 blocks
        if (placeTree(c.x, c.z, trunkH, rng)) {
          placed.push(c);
        }
      }
    }

    return placed.length;
  }

  function generate(newSeed) {
    if (typeof newSeed === 'number' && Number.isFinite(newSeed)) {
      currentSeed = newSeed >>> 0;
    }

    const rng = mulberry32(currentSeed);
    const fbmTerrain = createFbm2D(createValueNoise2D(rng), 4);
    const fbmDetail = createFbm2D(createValueNoise2D(rng), 3);

    const phaseA = rng() * Math.PI * 2;
    const phaseB = rng() * Math.PI * 2;
    const lakeX = 27 + (rng() - 0.5) * 2.2;
    const lakeZ = 25 + (rng() - 0.5) * 2.2;
    const lakeRx = 9.8 + (rng() - 0.5) * 1.4;
    const lakeRz = 9.2 + (rng() - 0.5) * 1.4;

    data.fill(BLOCK.AIR);
    glowstoneKeys.clear();
    dirtyChunks.clear();

    minTerrainY = WORLD_SIZE_Y;
    maxTerrainY = 0;

    // 1. Heightmap generation: FBM + gentle sinusoidal hills + scenic offset lake basin
    for (let z = 0; z < WORLD_SIZE_Z; z++) {
      for (let x = 0; x < WORLD_SIZE_X; x++) {
        const baseNoise = fbmTerrain(x * 0.055 + 3.1, z * 0.055 + 7.4);
        const ridgeNoise = fbmDetail(x * 0.11 + 11.7, z * 0.11 + 2.3);
        const sineHills =
          Math.sin(x * 0.135 + phaseA) * 0.5 +
          Math.cos(z * 0.115 + phaseB) * 0.5;

        // Gentle backdrop lift near north/east edges while keeping SW valley open
        const nx = x / (WORLD_SIZE_X - 1);
        const nz = z / (WORLD_SIZE_Z - 1);
        const backdropLift = smoothstep(0.35, 1.0, nx * 0.55 + (1 - nz) * 0.55) * 4.2;

        let rawH = 10.6 + (baseNoise - 0.5) * 6.8 + (ridgeNoise - 0.5) * 2.2 + sineHills * 1.55 + backdropLift;

        // Warped organic elliptical lake basin
        const shoreWarp = (fbmDetail(x * 0.16 + 19.4, z * 0.16 + 5.8) - 0.5) * 0.28;
        const dx = (x + 0.5 - lakeX) / lakeRx;
        const dz = (z + 0.5 - lakeZ) / lakeRz;
        const distNorm = Math.sqrt(dx * dx + dz * dz) + shoreWarp;

        if (distNorm < 1.25) {
          const bowl = 1 - smoothstep(0.22, 1.18, distNorm);
          const lakeTarget = 4.6 + ridgeNoise * 1.1;
          rawH = rawH * (1 - bowl) + lakeTarget * bowl;
        }

        const h = clamp(Math.round(rawH), 4, 20);
        heightMap[colIndex(x, z)] = h;
        if (h < minTerrainY) minTerrainY = h;
        if (h > maxTerrainY) maxTerrainY = h;
      }
    }

    // 2. Sandy shoreline mask
    const isSand = new Uint8Array(WORLD_SIZE_X * WORLD_SIZE_Z);
    for (let z = 0; z < WORLD_SIZE_Z; z++) {
      for (let x = 0; x < WORLD_SIZE_X; x++) {
        const h = heightMap[colIndex(x, z)];
        if (h <= SEA_LEVEL) {
          isSand[colIndex(x, z)] = 1;
        } else if (h === SEA_LEVEL + 1) {
          let touchesWater = false;
          for (let oz = -1; oz <= 1 && !touchesWater; oz++) {
            for (let ox = -1; ox <= 1; ox++) {
              if (ox === 0 && oz === 0) continue;
              const nx = x + ox;
              const nz = z + oz;
              if (nx < 0 || nx >= WORLD_SIZE_X || nz < 0 || nz >= WORLD_SIZE_Z) continue;
              if (heightMap[colIndex(nx, nz)] <= SEA_LEVEL) {
                const isCard = ox === 0 || oz === 0;
                if (isCard || rng() < 0.55) {
                  touchesWater = true;
                  break;
                }
              }
            }
          }
          if (touchesWater) isSand[colIndex(x, z)] = 1;
        }
      }
    }

    // 3. Stratification & lake water fill
    for (let z = 0; z < WORLD_SIZE_Z; z++) {
      for (let x = 0; x < WORLD_SIZE_X; x++) {
        const col = colIndex(x, z);
        const h = heightMap[col];
        const sandCol = isSand[col] === 1;

        for (let y = 0; y <= h; y++) {
          let blockId;
          if (y === 0) {
            blockId = BLOCK.COBBLESTONE;
          } else if (y < h - 3) {
            blockId = BLOCK.COBBLESTONE;
          } else if (y < h) {
            blockId = sandCol && y >= h - 2 ? BLOCK.SAND : BLOCK.DIRT;
          } else {
            blockId = sandCol ? BLOCK.SAND : BLOCK.GRASS;
          }
          data[voxelIndex(x, y, z)] = blockId;
        }

        if (h < SEA_LEVEL) {
          for (let y = h + 1; y <= SEA_LEVEL; y++) {
            data[voxelIndex(x, y, z)] = BLOCK.WATER;
          }
        }
      }
    }

    // 4. Natural accents: lakeside wooden dock, scenic spawn overlook, boulders, sparse trees
    const reserved = new Uint8Array(WORLD_SIZE_X * WORLD_SIZE_Z);
    const dockInfo = buildLakesideDock(lakeX, lakeZ, reserved);
    const spawn = findSpawnPoint(lakeX, lakeZ, dockInfo);
    spawnPoint = {
      x: spawn.x,
      y: spawn.y,
      z: spawn.z,
      yaw: spawn.yaw,
      pitch: spawn.pitch,
    };

    placeBoulderClusters(rng, spawn, reserved);
    treeCount = placeTrees(rng, spawn, reserved);

    // 5. Build all 9 chunk meshes immediately
    dirtyChunks.clear();
    rebuildAll();
  }

  function computeCornerAO(x, y, z, normal, corner) {
    const nx = normal[0];
    const ny = normal[1];
    const nz = normal[2];
    const sx = corner[0] === 1 ? 1 : -1;
    const sy = corner[1] === 1 ? 1 : -1;
    const sz = corner[2] === 1 ? 1 : -1;

    let s1 = 0;
    let s2 = 0;
    let c = 0;

    if (nx !== 0) {
      s1 = isOpaqueBlock(getBlockFast(x + nx, y + sy, z)) ? 1 : 0;
      s2 = isOpaqueBlock(getBlockFast(x + nx, y, z + sz)) ? 1 : 0;
      c = isOpaqueBlock(getBlockFast(x + nx, y + sy, z + sz)) ? 1 : 0;
    } else if (ny !== 0) {
      s1 = isOpaqueBlock(getBlockFast(x + sx, y + ny, z)) ? 1 : 0;
      s2 = isOpaqueBlock(getBlockFast(x, y + ny, z + sz)) ? 1 : 0;
      c = isOpaqueBlock(getBlockFast(x + sx, y + ny, z + sz)) ? 1 : 0;
    } else {
      s1 = isOpaqueBlock(getBlockFast(x + sx, y, z + nz)) ? 1 : 0;
      s2 = isOpaqueBlock(getBlockFast(x, y + sy, z + nz)) ? 1 : 0;
      c = isOpaqueBlock(getBlockFast(x + sx, y + sy, z + nz)) ? 1 : 0;
    }

    const level = s1 && s2 ? 0 : 3 - (s1 + s2 + c);
    return AO_CURVE[level];
  }

  function createEmptyBuffers() {
    const map = {};
    for (let i = 0; i < RENDER_GROUPS.length; i++) {
      const key = RENDER_GROUPS[i];
      map[key] = {
        positions: [],
        normals: [],
        uvs: [],
        colors: key === 'opaque' || key === 'cutout' || key === 'emissive' ? [] : null,
        indices: [],
      };
    }
    return map;
  }

  function buildChunk(cx, cz) {
    const chunk = chunks[cz * CHUNKS_X + cx];
    if (!chunk) return;

    const x0 = cx * CHUNK_SIZE;
    const z0 = cz * CHUNK_SIZE;
    const x1 = Math.min(WORLD_SIZE_X, x0 + CHUNK_SIZE);
    const z1 = Math.min(WORLD_SIZE_Z, z0 + CHUNK_SIZE);

    const buffers = createEmptyBuffers();

    for (let y = 0; y < WORLD_SIZE_Y; y++) {
      for (let z = z0; z < z1; z++) {
        const lz = z - z0;
        for (let x = x0; x < x1; x++) {
          const id = data[voxelIndex(x, y, z)];
          if (id === BLOCK.AIR) continue;
          const def = BLOCK_DEFS[id];
          if (!def || !def.renderGroup) continue;

          const groupName = def.renderGroup;
          const buf = buffers[groupName];
          const lx = x - x0;
          const isWater = id === BLOCK.WATER;
          const isGlass = id === BLOCK.GLASS;
          const isEmissive = groupName === 'emissive';
          const useAO = buf.colors !== null;

          let waterTopY = 1.0;
          if (isWater && getBlockFast(x, y + 1, z) !== BLOCK.WATER) {
            waterTopY = WATER_SURFACE_HEIGHT;
          }

          for (let f = 0; f < 6; f++) {
            const face = FACES[f];
            const nrm = face.normal;
            const neighbor = getBlockFast(x + nrm[0], y + nrm[1], z + nrm[2]);

            // Group-specific culling rules
            if (isOpaqueBlock(neighbor)) continue;
            if (isGlass && neighbor === BLOCK.GLASS) continue;
            if (isWater && neighbor === BLOCK.WATER) continue;

            const texKey = getBlockTextureKey(id, face.key);
            const uv = textures.getTileUV(texKey);
            if (!uv) continue;

            const baseVertex = buf.positions.length / 3;
            const aoVals = useAO ? [1, 1, 1, 1] : null;
            const isSideFace = nrm[1] === 0;
            const lowerWaterUV = isWater && waterTopY < 1.0 && isSideFace;

            for (let c = 0; c < 4; c++) {
              const corner = face.corners[c];
              const vy = isWater && corner[1] === 1 ? waterTopY : corner[1];
              buf.positions.push(lx + corner[0], y + vy, lz + corner[2]);
              buf.normals.push(nrm[0], nrm[1], nrm[2]);

              const uvc = face.uvCoords[c];
              const u = uvc[0] === 0 ? uv.u0 : uv.u1;
              let v;
              if (uvc[1] === 0) {
                v = uv.v0;
              } else if (lowerWaterUV) {
                v = uv.v0 + (uv.v1 - uv.v0) * waterTopY;
              } else {
                v = uv.v1;
              }
              buf.uvs.push(u, v);

              if (useAO) {
                const cornerAO = computeCornerAO(x, y, z, nrm, corner);
                aoVals[c] = cornerAO;
                const shadeVal = isEmissive
                  ? Math.max(0.86, cornerAO * face.shade)
                  : cornerAO * face.shade;
                buf.colors.push(shadeVal, shadeVal, shadeVal);
              }
            }

            // Flip quad diagonal to eliminate anisotropic AO interpolation seams
            if (useAO && aoVals[0] + aoVals[2] < aoVals[1] + aoVals[3]) {
              buf.indices.push(
                baseVertex + 1,
                baseVertex + 2,
                baseVertex + 3,
                baseVertex + 1,
                baseVertex + 3,
                baseVertex
              );
            } else {
              buf.indices.push(
                baseVertex,
                baseVertex + 1,
                baseVertex + 2,
                baseVertex,
                baseVertex + 2,
                baseVertex + 3
              );
            }
          }
        }
      }
    }

    let chunkTriangles = 0;
    for (let i = 0; i < RENDER_GROUPS.length; i++) {
      const groupName = RENDER_GROUPS[i];
      const oldMesh = chunk.meshes[groupName];
      if (oldMesh) {
        chunk.group.remove(oldMesh);
        oldMesh.geometry.dispose();
        chunk.meshes[groupName] = null;
      }

      const buf = buffers[groupName];
      if (buf.indices.length === 0) continue;

      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.Float32BufferAttribute(buf.positions, 3));
      geom.setAttribute('normal', new THREE.Float32BufferAttribute(buf.normals, 3));
      geom.setAttribute('uv', new THREE.Float32BufferAttribute(buf.uvs, 2));
      if (buf.colors) {
        geom.setAttribute('color', new THREE.Float32BufferAttribute(buf.colors, 3));
      }
      geom.setIndex(buf.indices);
      geom.computeBoundingSphere();

      const mesh = new THREE.Mesh(geom, textures.materials[groupName]);
      mesh.name = `chunk_${cx}_${cz}_${groupName}`;
      if (groupName === 'opaque' || groupName === 'cutout') {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      } else {
        mesh.castShadow = false;
        mesh.receiveShadow = true;
      }
      if (groupName === 'glass') mesh.renderOrder = 1;
      else if (groupName === 'water') mesh.renderOrder = 2;

      chunk.group.add(mesh);
      chunk.meshes[groupName] = mesh;
      chunkTriangles += buf.indices.length / 3;
    }

    chunk.triangles = chunkTriangles;
    chunkRebuilds += 1;
  }

  function rebuildDirtyChunks() {
    if (dirtyChunks.size === 0) return 0;
    let count = 0;
    dirtyChunks.forEach((chunkIdx) => {
      const cx = chunkIdx % CHUNKS_X;
      const cz = (chunkIdx - cx) / CHUNKS_X;
      buildChunk(cx, cz);
      count += 1;
    });
    dirtyChunks.clear();
    return count;
  }

  function rebuildAll() {
    dirtyChunks.clear();
    let count = 0;
    for (let cz = 0; cz < CHUNKS_Z; cz++) {
      for (let cx = 0; cx < CHUNKS_X; cx++) {
        buildChunk(cx, cz);
        count += 1;
      }
    }
    return count;
  }

  function getStats() {
    let totalSolid = 0;
    let totalWater = 0;
    let totalGrass = 0;
    let totalSand = 0;
    let totalLog = 0;
    let totalLeaves = 0;

    for (let i = 0; i < data.length; i++) {
      const id = data[i];
      if (id === BLOCK.AIR) continue;
      if (id === BLOCK.WATER) {
        totalWater += 1;
        continue;
      }
      if (isSolidBlock(id)) totalSolid += 1;
      if (id === BLOCK.GRASS) totalGrass += 1;
      else if (id === BLOCK.SAND) totalSand += 1;
      else if (id === BLOCK.LOG) totalLog += 1;
      else if (id === BLOCK.LEAVES) totalLeaves += 1;
    }

    let triangleCount = 0;
    let meshCount = 0;
    for (let i = 0; i < chunks.length; i++) {
      triangleCount += chunks[i].triangles;
      const meshes = chunks[i].meshes;
      for (let g = 0; g < RENDER_GROUPS.length; g++) {
        if (meshes[RENDER_GROUPS[g]]) meshCount += 1;
      }
    }

    return {
      seed: currentSeed,
      totalSolid,
      totalWater,
      totalGrass,
      totalSand,
      totalLog,
      totalLeaves,
      totalGlowstone: glowstoneKeys.size,
      treeCount,
      triangleCount,
      meshCount,
      chunkRebuilds,
      minTerrainY,
      maxTerrainY,
    };
  }

  function dispose() {
    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      for (let g = 0; g < RENDER_GROUPS.length; g++) {
        const key = RENDER_GROUPS[g];
        const mesh = chunk.meshes[key];
        if (mesh) {
          chunk.group.remove(mesh);
          mesh.geometry.dispose();
          chunk.meshes[key] = null;
        }
      }
      chunk.triangles = 0;
      rootGroup.remove(chunk.group);
    }
    dirtyChunks.clear();
    glowstoneKeys.clear();
  }

  // Generate initial procedural world immediately on creation
  generate(currentSeed);

  return {
    group: rootGroup,
    data,
    sizeX: WORLD_SIZE_X,
    sizeY: WORLD_SIZE_Y,
    sizeZ: WORLD_SIZE_Z,
    seaLevel: SEA_LEVEL,
    inBounds,
    getBlock,
    setBlock,
    getTopSolidY,
    getHeightAt,
    getSpawnPoint,
    getGlowstonePositions,
    generate,
    rebuildDirtyChunks,
    rebuildAll,
    getStats,
    dispose,
  };
}
