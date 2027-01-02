(function (global) {
  'use strict';

  const Game = (global.Game = global.Game || {});

  const WIDTH = 20;
  const HEIGHT = 20;

  // Tile legend:
  // 0: Walkable empty floor
  // 1: Red Brick Wall
  // 2: Mossy Stone Wall
  // 3: Riveted Steel Bunker Wall
  // 4: Ornate Banner Stone Wall
  // 5: EXIT Gate Door (solid goal wall)
  const grid = [
    //0  1  2  3  4  5  6  7  8  9 10 11 12 13 14 15 16 17 18 19
    [2, 2, 2, 2, 4, 2, 1, 1, 4, 1, 1, 1, 1, 3, 3, 3, 4, 3, 3, 3], // 00: North outer border
    [2, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 3, 0, 0, 0, 0, 0, 3], // 01: Spawn Room | NE Gallery | NE Tech Armory
    [4, 0, 0, 0, 0, 0, 1, 0, 0, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3], // 02: Spawn (2.5,2.5) facing flat brick wall x=6
    [2, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 3, 0, 0, 3], // 03: Spawn Room | Gallery divider | Armory pillar
    [2, 2, 2, 0, 0, 4, 1, 0, 0, 0, 0, 0, 1, 3, 0, 0, 0, 0, 0, 3], // 04: South doorway (3..4,4) w/ banner accent
    [2, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 3, 0, 0, 0, 0, 0, 3], // 05: Entry Vestibule | NE Gallery | NE Armory
    [2, 0, 0, 0, 0, 0, 1, 1, 2, 2, 0, 2, 2, 3, 3, 3, 0, 0, 3, 3], // 06: North doorways to Central Hub & Steel Bunker
    [2, 0, 0, 1, 4, 1, 1, 0, 0, 0, 0, 0, 0, 0, 3, 0, 0, 0, 0, 3], // 07: Dogleg turn South | Central Hub | Bunker
    [1, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 2, 0, 3, 0, 0, 0, 0, 3], // 08: South Corridor -> Central Hub (North pillars)
    [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3, 0, 0, 3], // 09: Main East-West Sightline -> Steel Bunker
    [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3], // 10: Central Pillar Arena | Bunker Corridor
    [1, 1, 0, 1, 1, 2, 2, 0, 0, 0, 0, 0, 0, 0, 3, 0, 3, 0, 0, 3], // 11: West Supply Alcove Doorway | Bunker pillar
    [1, 0, 0, 0, 0, 2, 2, 0, 4, 0, 0, 0, 4, 0, 3, 0, 0, 0, 0, 3], // 12: West Supply Alcove | Central Hub (Banner pillars)
    [1, 0, 0, 0, 0, 2, 2, 0, 0, 0, 0, 0, 0, 0, 3, 0, 0, 0, 0, 3], // 13: West Supply Alcove | Hub | Pre-Exit Resupply
    [1, 0, 0, 0, 0, 2, 2, 2, 2, 2, 0, 2, 2, 3, 3, 3, 0, 0, 3, 3], // 14: South Doorway | Exit Chamber Blast Doors
    [2, 2, 2, 2, 2, 2, 2, 2, 0, 0, 0, 0, 0, 0, 3, 0, 0, 0, 0, 3], // 15: South Barracks | Exit Chamber North
    [2, 0, 0, 0, 0, 0, 2, 2, 0, 0, 0, 3, 0, 0, 0, 0, 0, 0, 0, 4], // 16: SW Supply Vault | Barracks | Exit Chamber
    [2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 5], // 17: SW Vault -> Long Sightline -> EXIT GATE (19,17)
    [2, 0, 0, 0, 0, 0, 2, 2, 0, 0, 0, 0, 0, 0, 3, 0, 0, 0, 0, 4], // 18: SW Supply Vault | Barracks | Exit Chamber South
    [2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 4, 2, 2, 3, 3, 3, 3, 4, 3, 3]  // 19: South outer border
  ];

  const playerSpawn = {
    x: 2.5,
    y: 2.5,
    angle: 0 // Facing East (+x) directly toward the flat brick wall at x=6
  };

  const exitDoorTile = { x: 19, y: 17 };
  const exitCell = { x: 18, y: 17 };
  const exitPos = {
    x: 18.2,
    y: 17.5,
    radius: 0.85
  };

  function makeEnemy(id, type, x, y) {
    if (type === 'demon') {
      return {
        id: id,
        type: 'demon',
        x: x,
        y: y,
        hp: 140,
        maxHp: 140,
        speed: 1.3,
        damage: 16,
        attackRange: 5.0,
        attackCooldown: 1.5,
        detectRange: 10.0,
        score: 250
      };
    }
    return {
      id: id,
      type: 'guard',
      x: x,
      y: y,
      hp: 70,
      maxHp: 70,
      speed: 1.55,
      damage: 10,
      attackRange: 4.5,
      attackCooldown: 1.35,
      detectRange: 9.0,
      score: 100
    };
  }

  // 8 well-paced enemies: 6 guards + 2 heavy demons
  // None within 4.5 units of playerSpawn (2.5, 2.5), none with LOS to spawn at t=0
  const initialEnemies = [
    makeEnemy('enemy_1', 'guard', 4.5, 9.5),   // Southern corridor past entry bend
    makeEnemy('enemy_2', 'guard', 10.5, 8.5),  // Central Pillar Hub (North)
    makeEnemy('enemy_3', 'demon', 11.5, 11.5), // Central Pillar Hub (Heavy Demon #1)
    makeEnemy('enemy_4', 'guard', 15.5, 2.5),  // North-East Supply / Tech Armory Wing
    makeEnemy('enemy_5', 'guard', 8.5, 16.5),  // South Barracks / Vault Approach
    makeEnemy('enemy_6', 'guard', 17.5, 10.5), // East Riveted Steel Bunker Corridor
    makeEnemy('enemy_7', 'guard', 16.5, 15.5), // Exit Chamber flank guard
    makeEnemy('enemy_8', 'demon', 17.5, 17.5)  // Exit Chamber Heavy Demon boss defending EXIT Gate
  ];

  // 11 pickups: 5 medkits (amount: 30) + 6 ammo boxes (amount: 12)
  const initialPickups = [
    { id: 'ammo_1', type: 'ammo', x: 3.5, y: 5.5, amount: 12 },      // Visible near first corridor entrance
    { id: 'ammo_2', type: 'ammo', x: 3.5, y: 13.5, amount: 12 },     // West Supply Alcove
    { id: 'ammo_3', type: 'ammo', x: 10.5, y: 10.5, amount: 12 },    // Central Pillar Hub center
    { id: 'ammo_4', type: 'ammo', x: 17.5, y: 4.5, amount: 12 },     // North-East Tech Armory
    { id: 'ammo_5', type: 'ammo', x: 4.5, y: 16.5, amount: 12 },     // South-West Supply Vault
    { id: 'ammo_6', type: 'ammo', x: 15.5, y: 13.5, amount: 12 },    // Pre-Exit Steel Bunker resupply
    { id: 'medkit_1', type: 'medkit', x: 1.5, y: 13.5, amount: 30 }, // West Supply Alcove
    { id: 'medkit_2', type: 'medkit', x: 13.5, y: 7.5, amount: 30 }, // Central Pillar Hub (NE behind pillar)
    { id: 'medkit_3', type: 'medkit', x: 7.5, y: 1.5, amount: 30 },  // North-East Banner Gallery nook
    { id: 'medkit_4', type: 'medkit', x: 2.5, y: 17.5, amount: 30 }, // South-West Supply Vault
    { id: 'medkit_5', type: 'medkit', x: 18.5, y: 13.5, amount: 30 } // Pre-Exit Steel Bunker resupply
  ];

  function inBounds(gx, gy) {
    return gx >= 0 && gx < WIDTH && gy >= 0 && gy < HEIGHT;
  }

  function getTile(gx, gy) {
    const x = Math.floor(gx);
    const y = Math.floor(gy);
    if (!inBounds(x, y)) {
      return 1;
    }
    return grid[y][x];
  }

  function isWall(gx, gy) {
    return getTile(gx, gy) > 0;
  }

  function isPointSolid(px, py) {
    return isWall(Math.floor(px), Math.floor(py));
  }

  function isCircleBlocked(px, py, radius) {
    const r = radius === undefined ? 0 : radius;
    return (
      isPointSolid(px, py) ||
      isPointSolid(px - r, py - r) ||
      isPointSolid(px + r, py - r) ||
      isPointSolid(px - r, py + r) ||
      isPointSolid(px + r, py + r)
    );
  }

  function isExitZone(px, py) {
    return Math.hypot(px - exitPos.x, py - exitPos.y) <= exitPos.radius;
  }

  function validateConnectivity() {
    let borderClosed = grid.length === HEIGHT;
    if (borderClosed) {
      for (let y = 0; y < HEIGHT; y++) {
        if (!Array.isArray(grid[y]) || grid[y].length !== WIDTH) {
          borderClosed = false;
          break;
        }
        if (grid[y][0] <= 0 || grid[y][WIDTH - 1] <= 0) {
          borderClosed = false;
        }
      }
      if (borderClosed) {
        for (let x = 0; x < WIDTH; x++) {
          if (grid[0][x] <= 0 || grid[HEIGHT - 1][x] <= 0) {
            borderClosed = false;
          }
        }
      }
    }

    const invalidPlacements = [];
    const unreachableEnemies = [];
    const unreachablePickups = [];

    const startX = Math.floor(playerSpawn.x);
    const startY = Math.floor(playerSpawn.y);
    const visited = new Uint8Array(WIDTH * HEIGHT);
    let visitedCount = 0;

    if (!inBounds(startX, startY) || isWall(startX, startY) || isCircleBlocked(playerSpawn.x, playerSpawn.y, 0.49)) {
      invalidPlacements.push('playerSpawn');
    } else {
      const queue = [startX, startY];
      visited[startY * WIDTH + startX] = 1;
      visitedCount = 1;

      const dirs = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1]
      ];

      let head = 0;
      while (head < queue.length) {
        const cx = queue[head++];
        const cy = queue[head++];
        for (let i = 0; i < 4; i++) {
          const nx = cx + dirs[i][0];
          const ny = cy + dirs[i][1];
          if (!inBounds(nx, ny)) continue;
          const idx = ny * WIDTH + nx;
          if (visited[idx]) continue;
          if (grid[ny][nx] === 0) {
            visited[idx] = 1;
            visitedCount++;
            queue.push(nx, ny);
          }
        }
      }
    }

    const exitDoorValid =
      inBounds(exitDoorTile.x, exitDoorTile.y) && getTile(exitDoorTile.x, exitDoorTile.y) === 5;
    if (!exitDoorValid) {
      invalidPlacements.push('exitDoorTile');
    }

    const exitCellValid =
      inBounds(exitCell.x, exitCell.y) && !isWall(exitCell.x, exitCell.y);
    if (!exitCellValid) {
      invalidPlacements.push('exitCell');
    }
    const exitReachable =
      exitCellValid && visited[exitCell.y * WIDTH + exitCell.x] === 1;

    for (let i = 0; i < initialEnemies.length; i++) {
      const e = initialEnemies[i];
      const gx = Math.floor(e.x);
      const gy = Math.floor(e.y);
      const distSpawn = Math.hypot(e.x - playerSpawn.x, e.y - playerSpawn.y);
      if (
        !inBounds(gx, gy) ||
        isPointSolid(e.x, e.y) ||
        isCircleBlocked(e.x, e.y, 0.49) ||
        distSpawn < 4.5
      ) {
        invalidPlacements.push(e.id);
      }
      if (!inBounds(gx, gy) || visited[gy * WIDTH + gx] !== 1) {
        unreachableEnemies.push(e.id);
      }
    }

    for (let i = 0; i < initialPickups.length; i++) {
      const p = initialPickups[i];
      const gx = Math.floor(p.x);
      const gy = Math.floor(p.y);
      if (!inBounds(gx, gy) || isPointSolid(p.x, p.y) || isCircleBlocked(p.x, p.y, 0.49)) {
        invalidPlacements.push(p.id);
      }
      if (!inBounds(gx, gy) || visited[gy * WIDTH + gx] !== 1) {
        unreachablePickups.push(p.id);
      }
    }

    const ok =
      borderClosed &&
      exitDoorValid &&
      exitReachable &&
      unreachableEnemies.length === 0 &&
      unreachablePickups.length === 0 &&
      invalidPlacements.length === 0;

    return {
      ok: ok,
      visitedCount: visitedCount,
      exitReachable: exitReachable,
      unreachableEnemies: unreachableEnemies,
      unreachablePickups: unreachablePickups,
      invalidPlacements: invalidPlacements,
      borderClosed: borderClosed
    };
  }

  Game.Map = {
    WIDTH: WIDTH,
    HEIGHT: HEIGHT,
    TILES: {
      EMPTY: 0,
      BRICK: 1,
      MOSS: 2,
      STEEL: 3,
      BANNER: 4,
      EXIT: 5
    },
    grid: grid,
    playerSpawn: playerSpawn,
    exitPos: exitPos,
    exitCell: exitCell,
    exitDoorTile: exitDoorTile,
    initialEnemies: initialEnemies,
    initialPickups: initialPickups,
    inBounds: inBounds,
    getTile: getTile,
    isWall: isWall,
    isPointSolid: isPointSolid,
    isCircleBlocked: isCircleBlocked,
    isExitZone: isExitZone,
    validateConnectivity: validateConnectivity
  };
})(window);
