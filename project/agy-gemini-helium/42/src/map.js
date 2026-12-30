// Handcrafted 18x18 fortress/citadel maze with interconnected loops, sightlines,
// enemy squads, pickups, exit sanctuary, and BFS connectivity validation.
G.Map = (function () {
  // 0 = empty floor
  // 1 = weathered red brick
  // 2 = carved fortress stone
  // 3 = industrial tech/iron panel
  // 4 = ornate citadel banner stone
  // 5 = EXIT gate portal wall
  const grid = [
    //0  1  2  3  4  5  6  7  8  9 10 11 12 13 14 15 16 17
    [2, 2, 4, 2, 2, 2, 4, 2, 4, 2, 4, 2, 3, 4, 3, 4, 3, 3], // 0  North outer border
    [2, 0, 0, 0, 2, 4, 0, 2, 0, 4, 0, 2, 4, 3, 0, 0, 4, 3], // 1  NW gallery, throne alcoves, exit sanctuary
    [4, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 5, 3], // 2  Grand Throne/Banner Hall -> EXIT gate (16,2)
    [2, 0, 0, 0, 2, 4, 0, 0, 0, 0, 0, 0, 4, 3, 0, 0, 4, 3], // 3  NW gallery & throne colonnade south
    [2, 2, 0, 2, 2, 4, 4, 0, 2, 0, 2, 4, 3, 3, 0, 0, 3, 3], // 4  North approaches (west, center, east)
    [2, 2, 0, 2, 1, 2, 0, 0, 0, 0, 0, 0, 3, 3, 0, 0, 3, 3], // 5  Mid-north transition
    [2, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 3, 0, 0, 0, 0, 3], // 6  West armory north / courtyard / reactor top
    [2, 0, 4, 0, 0, 0, 2, 0, 0, 0, 4, 0, 0, 0, 3, 0, 0, 3], // 7  Banner monument (2,7) / pillars / reactor core
    [2, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 3, 0, 3, 0, 0, 3], // 8  West armory / courtyard / reactor west+east
    [2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3, 0, 0, 0, 0, 3], // 9  West armory south / courtyard / reactor cross
    [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3, 0, 0, 3], // 10 Main E-W artery / reactor lower core
    [1, 3, 0, 2, 1, 0, 4, 0, 0, 0, 2, 0, 3, 0, 3, 0, 3, 3], // 11 Entrance hall framed / courtyard south pillars
    [1, 2, 0, 4, 1, 0, 0, 0, 0, 0, 0, 0, 3, 0, 0, 0, 0, 3], // 12 Entrance hall mid / courtyard rim / reactor south
    [1, 4, 0, 1, 1, 2, 1, 0, 0, 0, 1, 2, 3, 3, 0, 3, 0, 3], // 13 Entrance banner / south courtyard arch
    [1, 1, 0, 3, 3, 3, 3, 0, 3, 0, 3, 3, 3, 0, 0, 0, 0, 3], // 14 Spawn framing (brick left, tech right) / bay
    [1, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3], // 15 Starting bay (2.5,15.5) -> tech service corridor
    [1, 2, 1, 3, 1, 3, 4, 3, 1, 3, 4, 3, 1, 3, 3, 4, 3, 3], // 16 Textured south inner wall
    [1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3], // 17 South outer border
  ];

  const height = grid.length;
  const width = grid[0].length;

  // Player spawns in the SW bay facing North down the layered entrance hall.
  const spawn = {
    x: 2.5,
    y: 15.5,
    dirX: 0,
    dirY: -1,
    planeX: G.CONST.FOV_SCALE,
    planeY: 0,
  };

  // Glowing EXIT gate on the east wall of the NE Sanctuary, visible straight down the Throne Hall.
  const exitGateTile = { x: 16, y: 2 };
  const exitZone = {
    x: 15.5,
    y: 2.5,
    radius: 0.55,
  };

  // 10 balanced enemies: 7 troopers, 3 enforcers (all >= 5.0 tiles from spawn).
  const enemies = [
    { id: 1, type: 'trooper', x: 7.5, y: 15.5 },   // Tech service corridor patrol (dist 5.00)
    { id: 2, type: 'trooper', x: 3.5, y: 9.5 },    // Grand entrance crossroads guard (dist 6.08)
    { id: 3, type: 'trooper', x: 1.5, y: 7.5 },    // West stone armory guard (dist 8.06)
    { id: 4, type: 'trooper', x: 7.5, y: 8.5 },    // Central courtyard west flank (dist 8.60)
    { id: 5, type: 'trooper', x: 9.5, y: 11.5 },   // Central courtyard SE cover (dist 8.06)
    { id: 6, type: 'enforcer', x: 9.5, y: 7.5 },   // Central courtyard north commander (dist 10.63)
    { id: 7, type: 'trooper', x: 13.5, y: 12.5 },  // East reactor hallway south entry (dist 11.40)
    { id: 8, type: 'enforcer', x: 15.5, y: 9.5 },  // East reactor hallway flanker (dist 14.32)
    { id: 9, type: 'trooper', x: 2.5, y: 3.5 },    // NW gallery guard (dist 12.00)
    { id: 10, type: 'enforcer', x: 12.5, y: 2.5 }, // Throne/Exit sanctuary guardian (dist 16.40)
  ];

  // 13 pickups: 4 medkits, 5 ammo crates, 4 gold data cores/medals (treasure).
  const pickups = [
    // Medkits (4)
    { id: 1, type: 'medkit', x: 1.5, y: 6.5 },     // West stone armory
    { id: 2, type: 'medkit', x: 11.5, y: 15.5 },   // Tech service corridor east
    { id: 3, type: 'medkit', x: 8.5, y: 5.5 },     // North courtyard approach
    { id: 4, type: 'medkit', x: 15.5, y: 6.5 },    // East reactor north landing
    // Ammo crates (5)
    { id: 5, type: 'ammo', x: 1.5, y: 8.5 },       // West stone armory
    { id: 6, type: 'ammo', x: 5.5, y: 10.5 },      // Central courtyard west entry
    { id: 7, type: 'ammo', x: 10.5, y: 9.5 },      // Central courtyard east flank
    { id: 8, type: 'ammo', x: 13.5, y: 14.5 },     // SE industrial loading bay
    { id: 9, type: 'ammo', x: 8.5, y: 1.5 },       // Throne hall banner alcove
    // Gold data cores / medals (4)
    { id: 10, type: 'treasure', x: 2.5, y: 11.5 }, // Opening sightline (4.0 tiles straight north!)
    { id: 11, type: 'treasure', x: 8.5, y: 9.5 },  // Central courtyard centerpiece
    { id: 12, type: 'treasure', x: 1.5, y: 1.5 },  // NW gallery reward
    { id: 13, type: 'treasure', x: 15.5, y: 11.5 }, // East reactor lane reward
  ];

  function getTile(gx, gy) {
    const ix = Math.floor(gx);
    const iy = Math.floor(gy);
    if (ix < 0 || iy < 0 || ix >= width || iy >= height) {
      return 1;
    }
    return grid[iy][ix];
  }

  function isWall(gx, gy) {
    return getTile(gx, gy) > 0;
  }

  function isExitTile(gx, gy) {
    return getTile(gx, gy) === 5;
  }

  function cloneEnemies() {
    return enemies.map((e) => ({ ...e }));
  }

  function clonePickups() {
    return pickups.map((p) => ({ ...p }));
  }

  function validateConnectivity() {
    let borderValid = true;
    for (let x = 0; x < width; x++) {
      if (grid[0][x] <= 0 || grid[height - 1][x] <= 0) borderValid = false;
    }
    for (let y = 0; y < height; y++) {
      if (grid[y][0] <= 0 || grid[y][width - 1] <= 0) borderValid = false;
    }

    const entitiesInWalls = [];
    const spawnGX = Math.floor(spawn.x);
    const spawnGY = Math.floor(spawn.y);
    if (getTile(spawnGX, spawnGY) !== 0) {
      entitiesInWalls.push('spawn');
    }

    const exitGX = Math.floor(exitZone.x);
    const exitGY = Math.floor(exitZone.y);
    if (getTile(exitGX, exitGY) !== 0) {
      entitiesInWalls.push('exitZone');
    }

    for (const e of enemies) {
      if (getTile(e.x, e.y) !== 0) {
        entitiesInWalls.push(`enemy:${e.id}`);
      }
    }
    for (const p of pickups) {
      if (getTile(p.x, p.y) !== 0) {
        entitiesInWalls.push(`pickup:${p.id}`);
      }
    }

    // 4-connected BFS flood-fill from spawn tile
    const visited = new Uint8Array(width * height);
    const queue = [];
    let reachableCount = 0;

    if (getTile(spawnGX, spawnGY) === 0) {
      visited[spawnGY * width + spawnGX] = 1;
      queue.push(spawnGX, spawnGY);
      reachableCount = 1;
    }

    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    let head = 0;
    while (head < queue.length) {
      const cx = queue[head++];
      const cy = queue[head++];
      for (let i = 0; i < 4; i++) {
        const nx = cx + dirs[i][0];
        const ny = cy + dirs[i][1];
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const idx = ny * width + nx;
        if (visited[idx] || grid[ny][nx] !== 0) continue;
        visited[idx] = 1;
        reachableCount++;
        queue.push(nx, ny);
      }
    }

    const isReachable = (x, y) => {
      const gx = Math.floor(x);
      const gy = Math.floor(y);
      if (gx < 0 || gy < 0 || gx >= width || gy >= height) return false;
      return visited[gy * width + gx] === 1;
    };

    const exitGateValid = isExitTile(exitGateTile.x, exitGateTile.y);
    const exitZoneReachable = isReachable(exitZone.x, exitZone.y);
    const exitAdjacentReachable = dirs.some(([dx, dy]) =>
      isReachable(exitGateTile.x + dx, exitGateTile.y + dy)
    );
    const unreachableExit = !(exitGateValid && exitZoneReachable && exitAdjacentReachable);

    const unreachableEnemies = [];
    for (const e of enemies) {
      if (!isReachable(e.x, e.y)) unreachableEnemies.push(e.id);
    }

    const unreachablePickups = [];
    for (const p of pickups) {
      if (!isReachable(p.x, p.y)) unreachablePickups.push(p.id);
    }

    const ok =
      borderValid &&
      entitiesInWalls.length === 0 &&
      !unreachableExit &&
      unreachableEnemies.length === 0 &&
      unreachablePickups.length === 0;

    return {
      ok,
      reachableCount,
      unreachableExit,
      unreachableEnemies,
      unreachablePickups,
      borderValid,
      entitiesInWalls,
    };
  }

  return {
    width,
    height,
    grid,
    spawn,
    exitGateTile,
    exitZone,
    enemies,
    pickups,
    getTile,
    isWall,
    isExitTile,
    cloneEnemies,
    clonePickups,
    validateConnectivity,
  };
})();
