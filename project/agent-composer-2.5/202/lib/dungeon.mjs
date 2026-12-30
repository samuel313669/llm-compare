import { makeRng, randInt } from "./rng.mjs";

export const TILE = { WALL: 0, FLOOR: 1, DOOR: 2 };
export const ROOM = {
  WARD: "ward",
  ARCHIVE: "archive",
  OR: "operating",
  CORNER: "corner",
  ELEVATOR: "elevator",
  HALL: "hall",
  IRON: "iron_gate",
};

const MAP_W = 48;
const MAP_H = 36;

function blank() {
  return Array.from({ length: MAP_H }, () => Uint8Array.from({ length: MAP_W }, () => TILE.WALL));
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
  for (let x = a; x <= b; x++) grid[y][x] = TILE.FLOOR;
}

function carveVert(grid, y1, y2, x) {
  const a = Math.min(y1, y2);
  const b = Math.max(y1, y2);
  for (let y = a; y <= b; y++) grid[y][x] = TILE.FLOOR;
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

/** @returns {{ grid: Uint8Array[], rooms: object[], spawn: {x,y}, elevator: {x,y,w,h} }} */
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
    { type: ROOM.HALL, w: 4, h: 12 },
    { type: ROOM.IRON, w: 4, h: 4 },
    { type: ROOM.HALL, w: 6, h: 4 },
    { type: ROOM.WARD, w: 6, h: 6 },
  ];

  for (const spec of specs) {
    let placed = false;
    for (let attempt = 0; attempt < 60 && !placed; attempt++) {
      const w = spec.w + randInt(rng, -1, 1);
      const h = spec.h + randInt(rng, -1, 1);
      const x = randInt(rng, 2, MAP_W - w - 3);
      const y = randInt(rng, 2, MAP_H - h - 3);
      let overlap = false;
      for (const r of rooms) {
        if (x < r.x + r.w + 2 && x + w + 2 > r.x && y < r.y + r.h + 2 && y + h + 2 > r.y) {
          overlap = true;
          break;
        }
      }
      if (overlap) continue;
      carveRoom(grid, x, y, w, h);
      const cx = (x + x + w) >> 1;
      const cy = (y + y + h) >> 1;
      rooms.push({ ...spec, x, y, w, h, cx, cy });
      placed = true;
    }
  }

  for (let i = 1; i < rooms.length; i++) {
    const a = rooms[i - 1];
    const b = rooms[i];
    connect(grid, a.cx, a.cy, b.cx, b.cy, rng);
  }
  // loop edge
  const first = rooms[0];
  const last = rooms[rooms.length - 1];
  if (rng() > 0.35) connect(grid, first.cx, first.cy, last.cx, last.cy, rng);

  const spawnRoom = rooms.find((r) => r.type === ROOM.WARD) || rooms[0];
  const elevRoom = rooms.find((r) => r.type === ROOM.ELEVATOR) || rooms[rooms.length - 1];
  const spawn = { x: spawnRoom.cx, y: spawnRoom.cy };

  // props seeds
  const props = [];
  for (const r of rooms) {
    const n = randInt(rng, 1, 3);
    for (let i = 0; i < n; i++) {
      props.push({
        kind: ["crate", "cabinet", "keycard", "emergency_light"][randInt(rng, 0, 3)],
        x: randInt(rng, r.x + 1, r.x + r.w - 2),
        y: randInt(rng, r.y + 1, r.y + r.h - 2),
        room: r.type,
      });
    }
  }

  return {
    MAP_W,
    MAP_H,
    grid,
    rooms,
    spawn,
    elevator: { x: elevRoom.cx, y: elevRoom.cy, room: elevRoom },
    props,
    ironDoors: rooms.filter((r) => r.type === ROOM.IRON).map((r) => ({ x: r.cx, y: r.cy })),
  };
}