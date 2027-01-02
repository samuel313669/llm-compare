import { makeRng, randInt, pick } from "./rng.mjs";
import { TILE, bfsDistance, findPath } from "./pathfind.mjs";

export { TILE };
export const ROOM = {
  WARD: "ward",
  ARCHIVE: "archive",
  OR: "operating",
  CORNER: "corner",
  ELEVATOR: "elevator",
  HALL: "hall",
  IRON: "iron_gate",
};

export const MAP_W = 42;
export const MAP_H = 32;

const ROOM_NAMES = {
  ward: "病房",
  archive: "档案室",
  operating: "手术室",
  corner: "走廊拐角",
  elevator: "逃生电梯间",
  hall: "长廊",
  iron_gate: "锁闭铁门",
};

function blank() {
  return Array.from({ length: MAP_H }, () => Array.from({ length: MAP_W }, () => TILE.WALL));
}

function carveRoom(grid, x, y, w, h) {
  for (let j = y; j < y + h; j++) {
    for (let i = x; i < x + w; i++) {
      grid[j][i] = TILE.FLOOR;
    }
  }
}

function carveHorz(grid, x1, x2, y) {
  const a = Math.min(x1, x2);
  const b = Math.max(x1, x2);
  for (let x = a; x <= b; x++) {
    if (grid[y][x] === TILE.WALL) grid[y][x] = TILE.FLOOR;
  }
}

function carveVert(grid, y1, y2, x) {
  const a = Math.min(y1, y2);
  const b = Math.max(y1, y2);
  for (let y = a; y <= b; y++) {
    if (grid[y][x] === TILE.WALL) grid[y][x] = TILE.FLOOR;
  }
}

function connect(grid, ax, ay, bx, by, rng) {
  if (randInt(rng, 0, 1) === 0) {
    carveHorz(grid, ax, bx, ay);
    carveVert(grid, ay, by, bx);
  } else {
    carveVert(grid, ay, by, ax);
    carveHorz(grid, ax, bx, by);
  }
}

function overlaps(rooms, x, y, w, h, pad = 2) {
  for (const r of rooms) {
    if (x < r.x + r.w + pad && x + w + pad > r.x && y < r.y + r.h + pad && y + h + pad > r.y) {
      return true;
    }
  }
  return false;
}

function inRoom(room, x, y) {
  return x >= room.x && x < room.x + room.w && y >= room.y && y < room.y + room.h;
}

function neighborsFloor(grid, x, y) {
  let n = 0;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nx = x + dx;
    const ny = y + dy;
    if (ny >= 0 && nx >= 0 && ny < MAP_H && nx < MAP_W && grid[ny][nx] !== TILE.WALL) n++;
  }
  return n;
}

function sealElevatorEntrances(grid, elevRoom, spawn) {
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const mouths = [];
  const seen = new Set();
  for (let y = elevRoom.y; y < elevRoom.y + elevRoom.h; y++) {
    for (let x = elevRoom.x; x < elevRoom.x + elevRoom.w; x++) {
      if (grid[y][x] === TILE.WALL) continue;
      for (const [dx, dy] of dirs) {
        const nx = x + dx;
        const ny = y + dy;
        if (inRoom(elevRoom, nx, ny)) continue;
        if (ny < 0 || nx < 0 || ny >= MAP_H || nx >= MAP_W) continue;
        if (grid[ny][nx] !== TILE.FLOOR && grid[ny][nx] !== TILE.DOOR) continue;
        const key = `${nx},${ny}`;
        if (seen.has(key)) continue;
        seen.add(key);
        mouths.push({ x: nx, y: ny });
      }
    }
  }
  if (mouths.length <= 1) return mouths[0] || null;
  const dist = bfsDistance(grid, spawn.x, spawn.y, true);
  mouths.sort((a, b) => (dist[a.y * MAP_W + a.x] ?? 9999) - (dist[b.y * MAP_W + b.x] ?? 9999));
  const keep = mouths[0];
  for (let i = 1; i < mouths.length; i++) {
    grid[mouths[i].y][mouths[i].x] = TILE.WALL;
  }
  return keep;
}

function placeIronDoor(grid, spawn, elevator, rooms) {
  const path = findPath(grid, spawn.x, spawn.y, elevator.x, elevator.y, () => false, true);
  if (!path || path.length < 3) return null;
  const elevRoom = rooms.find((r) => r.type === ROOM.ELEVATOR);
  const spawnRoom = rooms.find((r) => r.type === ROOM.WARD) || rooms[0];
  const candidates = [];
  for (let i = 1; i < path.length - 1; i++) {
    const p = path[i];
    if (elevRoom && inRoom(elevRoom, p.x, p.y)) continue;
    if (spawnRoom && inRoom(spawnRoom, p.x, p.y)) continue;
    if (neighborsFloor(grid, p.x, p.y) <= 2) candidates.push(p);
  }
  const ordered = candidates.length ? candidates : path.slice(1, -1);
  for (let i = ordered.length - 1; i >= 0; i--) {
    const cell = ordered[i];
    const prev = grid[cell.y][cell.x];
    grid[cell.y][cell.x] = TILE.DOOR;
    const dist = bfsDistance(grid, spawn.x, spawn.y, false);
    const elevIdx = elevator.y * grid[0].length + elevator.x;
    if (dist[elevIdx] === -1) return { x: cell.x, y: cell.y };
    grid[cell.y][cell.x] = prev;
  }
  const fallback = ordered[ordered.length - 1] || path[Math.max(1, path.length - 3)];
  grid[fallback.y][fallback.x] = TILE.DOOR;
  return { x: fallback.x, y: fallback.y };
}

function reachableWithoutDoor(grid, sx, sy) {
  return bfsDistance(grid, sx, sy, false);
}

/**
 * Seeded hospital / lab floor.
 * @returns {{
 *  seed:number, depth:number, mapW:number, mapH:number, grid:number[][],
 *  rooms:object[], spawn:{x:number,y:number}, elevator:{x:number,y:number},
 *  door:{x:number,y:number}|null, props:object[], pillars:{x:number,y:number}[]
 * }}
 */
export function generateFloor(seed, depth = 1) {
  const rng = makeRng((seed * 9973 + depth * 7919) >>> 0);
  const grid = blank();
  const rooms = [];
  const specs = [
    { type: ROOM.WARD, w: 8, h: 7 },
    { type: ROOM.ARCHIVE, w: 9, h: 6 },
    { type: ROOM.OR, w: 10, h: 8 },
    { type: ROOM.CORNER, w: 5, h: 5 },
    { type: ROOM.ELEVATOR, w: 6, h: 6 },
    { type: ROOM.HALL, w: 4, h: 11 },
    { type: ROOM.IRON, w: 5, h: 4 },
    { type: ROOM.HALL, w: 7, h: 4 },
    { type: ROOM.WARD, w: 6, h: 6 },
  ];
  if (depth >= 2) specs.push({ type: ROOM.ARCHIVE, w: 7, h: 5 });
  if (depth >= 3) specs.push({ type: ROOM.OR, w: 8, h: 6 });

  for (const spec of specs) {
    let placed = false;
    for (let attempt = 0; attempt < 80 && !placed; attempt++) {
      const w = Math.max(4, spec.w + randInt(rng, -1, 1));
      const h = Math.max(4, spec.h + randInt(rng, -1, 1));
      const x = randInt(rng, 2, MAP_W - w - 3);
      const y = randInt(rng, 2, MAP_H - h - 3);
      if (overlaps(rooms, x, y, w, h)) continue;
      carveRoom(grid, x, y, w, h);
      rooms.push({
        ...spec,
        w,
        h,
        x,
        y,
        cx: x + (w >> 1),
        cy: y + (h >> 1),
        name: ROOM_NAMES[spec.type],
      });
      placed = true;
    }
    if (!placed) {
      const w = spec.w;
      const h = spec.h;
      const x = 2 + (rooms.length * 3) % Math.max(1, MAP_W - w - 4);
      const y = 2 + ((rooms.length * 5) % Math.max(1, MAP_H - h - 4));
      carveRoom(grid, x, y, w, h);
      rooms.push({
        ...spec,
        w,
        h,
        x,
        y,
        cx: x + (w >> 1),
        cy: y + (h >> 1),
        name: ROOM_NAMES[spec.type],
      });
    }
  }

  const elevRoom = rooms.find((r) => r.type === ROOM.ELEVATOR) || rooms[rooms.length - 1];
  const others = rooms.filter((r) => r !== elevRoom);
  for (let i = 1; i < others.length; i++) {
    connect(grid, others[i - 1].cx, others[i - 1].cy, others[i].cx, others[i].cy, rng);
  }
  if (others.length > 3 && rng() > 0.28) {
    connect(grid, others[0].cx, others[0].cy, others[others.length - 1].cx, others[others.length - 1].cy, rng);
  }
  if (others.length > 5) {
    connect(grid, others[2].cx, others[2].cy, others[5].cx, others[5].cy, rng);
  }

  let nearest = others[0];
  let nearestD = Infinity;
  for (const r of others) {
    const d = Math.abs(r.cx - elevRoom.cx) + Math.abs(r.cy - elevRoom.cy);
    if (d < nearestD) {
      nearestD = d;
      nearest = r;
    }
  }
  connect(grid, nearest.cx, nearest.cy, elevRoom.cx, elevRoom.cy, rng);

  const spawnRoom = rooms.find((r) => r.type === ROOM.WARD) || rooms[0];
  const spawn = { x: spawnRoom.cx, y: spawnRoom.cy };
  const elevator = { x: elevRoom.cx, y: elevRoom.cy };

  const pillars = [];
  for (const r of rooms) {
    if (r.w < 7 || r.h < 6) continue;
    const px = r.x + 2 + randInt(rng, 0, Math.max(0, r.w - 5));
    const py = r.y + 2 + randInt(rng, 0, Math.max(0, r.h - 5));
    if (px === r.cx && py === r.cy) continue;
    if (grid[py][px] === TILE.FLOOR) {
      grid[py][px] = TILE.PILLAR;
      pillars.push({ x: px, y: py });
    }
    if (r.w >= 9 && r.h >= 7) {
      const qx = r.x + r.w - 3;
      const qy = r.y + r.h - 3;
      if (grid[qy][qx] === TILE.FLOOR && !(qx === r.cx && qy === r.cy)) {
        grid[qy][qx] = TILE.PILLAR;
        pillars.push({ x: qx, y: qy });
      }
    }
  }

  sealElevatorEntrances(grid, elevRoom, spawn);
  const door = placeIronDoor(grid, spawn, elevator, rooms);

  const dist = reachableWithoutDoor(grid, spawn.x, spawn.y);
  const props = [];
  const kindsCycle = ["crate", "cabinet", "emergency_light", "crate", "cabinet"];

  for (const r of rooms) {
    const n = randInt(rng, 2, 3);
    for (let i = 0; i < n; i++) {
      let px = randInt(rng, r.x + 1, r.x + r.w - 2);
      let py = randInt(rng, r.y + 1, r.y + r.h - 2);
      if (grid[py][px] !== TILE.FLOOR) {
        px = r.cx;
        py = r.cy;
      }
      if (grid[py][px] !== TILE.FLOOR) continue;
      props.push({
        kind: pick(rng, kindsCycle),
        x: px,
        y: py,
        taken: false,
        room: r.type,
      });
    }
  }

  let keyPlaced = false;
  const keyRooms = rooms.filter((r) => r.type !== ROOM.ELEVATOR && r.type !== ROOM.WARD);
  for (const r of keyRooms.concat(rooms)) {
    if (r.type === ROOM.ELEVATOR || r === spawnRoom) continue;
    const idx = r.cy * MAP_W + r.cx;
    if (dist[idx] >= 0) {
      props.push({ kind: "keycard", x: r.cx, y: r.cy, taken: false, room: r.type });
      keyPlaced = true;
      break;
    }
  }
  if (!keyPlaced) {
    props.push({ kind: "keycard", x: spawn.x, y: spawn.y, taken: false, room: spawnRoom.type });
  }

  if (!props.some((p) => p.kind === "emergency_light")) {
    props.push({
      kind: "emergency_light",
      x: spawn.x,
      y: Math.min(MAP_H - 2, spawn.y + 1),
      taken: false,
      room: spawnRoom.type,
    });
  }

  return {
    seed,
    depth,
    mapW: MAP_W,
    mapH: MAP_H,
    grid,
    rooms,
    spawn,
    elevator,
    door,
    props,
    pillars,
  };
}

export function requiredRoomTypes() {
  return [ROOM.WARD, ROOM.ARCHIVE, ROOM.OR, ROOM.CORNER, ROOM.IRON, ROOM.ELEVATOR];
}
