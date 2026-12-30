import { keyOf } from './maps.js';

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

export function inBounds(map, x, y) {
  return x >= 0 && y >= 0 && x < map.w && y < map.h;
}

export function cellAt(map, x, y) {
  if (!inBounds(map, x, y)) return null;
  return map.cells[y][x];
}

export function isWalkable(map, x, y, state) {
  const c = cellAt(map, x, y);
  if (!c || !c.walk) return false;
  const k = keyOf(x, y);
  if (c.node && state.isolated.has(k)) return false;
  if (state.blocked && state.blocked.has(k)) return false;
  return true;
}

export function moveCost(map, x, y, state) {
  const c = cellAt(map, x, y);
  if (!c) return 99;
  if (c.old) return 2.25;
  if (state.downgraded && state.downgraded.has(keyOf(x, y))) return 2.25;
  return 1;
}

export function neighbors(map, x, y, state) {
  const out = [];
  for (const [dx, dy] of DIRS) {
    const nx = x + dx;
    const ny = y + dy;
    if (isWalkable(map, nx, ny, state)) out.push([nx, ny]);
  }
  return out;
}

/** Dijkstra from start to nearest exit. Returns { path:[{x,y}...], cost, exitId } or null. */
export function findPath(map, sx, sy, state, goalFilter) {
  if (!isWalkable(map, sx, sy, state) && !isExitCell(map, sx, sy)) {
    // start may be a just-opened cell; if isolated, fail
    const c = cellAt(map, sx, sy);
    if (!c || !c.walk) return null;
  }
  const startK = keyOf(sx, sy);
  const dist = new Map();
  const prev = new Map();
  const pq = [{ x: sx, y: sy, c: 0 }];
  dist.set(startK, 0);

  const exits = map.exits.filter((e) => !goalFilter || goalFilter(e));
  const exitKeys = new Set(exits.map((e) => keyOf(e.x, e.y)));

  while (pq.length) {
    pq.sort((a, b) => a.c - b.c);
    const cur = pq.shift();
    const ck = keyOf(cur.x, cur.y);
    if (cur.c !== dist.get(ck)) continue;
    if (exitKeys.has(ck) && !(cur.x === sx && cur.y === sy && !exitKeys.has(startK))) {
      const path = [];
      let k = ck;
      while (k) {
        const [x, y] = k.split(',').map(Number);
        path.push({ x, y });
        k = prev.get(k);
      }
      path.reverse();
      const exit = exits.find((e) => e.x === cur.x && e.y === cur.y);
      return { path, cost: cur.c, exitId: exit.id, exit };
    }
    for (const [nx, ny] of neighbors(map, cur.x, cur.y, state)) {
      const nk = keyOf(nx, ny);
      const nc = cur.c + moveCost(map, nx, ny, state);
      if (!dist.has(nk) || nc < dist.get(nk) - 1e-9) {
        dist.set(nk, nc);
        prev.set(nk, ck);
        pq.push({ x: nx, y: ny, c: nc });
      }
    }
  }
  return null;
}

function isExitCell(map, x, y) {
  return map.exits.some((e) => e.x === x && e.y === y);
}

export function routesForEntrances(map, state) {
  const routes = {};
  for (const ent of map.entrances) {
    const r = findPath(map, ent.x, ent.y, state);
    routes[ent.id] = r;
  }
  return routes;
}

export function allEntrancesConnected(map, state) {
  for (const ent of map.entrances) {
    if (!findPath(map, ent.x, ent.y, state)) return false;
  }
  return true;
}

export function enemiesHavePath(map, state, enemies) {
  for (const e of enemies) {
    if (!e.alive || e.flying) continue;
    const x = e.cx;
    const y = e.cy;
    if (!findPath(map, x, y, state)) return false;
  }
  return true;
}

export function cloneState(state) {
  return {
    isolated: new Set(state.isolated),
    blocked: new Set(state.blocked || []),
    downgraded: new Set(state.downgraded || []),
  };
}

export function pathSignature(route) {
  if (!route) return '';
  return route.path.map((p) => keyOf(p.x, p.y)).join('>');
}

export function pathCells(route) {
  if (!route) return new Set();
  return new Set(route.path.map((p) => keyOf(p.x, p.y)));
}

/** True if new path is more than a 1-cell sidestep around a blocked node. */
export function isMeaningfulReroute(oldRoute, newRoute) {
  if (!oldRoute || !newRoute) return oldRoute !== newRoute;
  if (pathSignature(oldRoute) === pathSignature(newRoute)) return false;
  const a = pathCells(oldRoute);
  const b = pathCells(newRoute);
  let diff = 0;
  for (const k of a) if (!b.has(k)) diff++;
  for (const k of b) if (!a.has(k)) diff++;
  return diff >= 4;
}

export function worldPos(x, y, cellSize, ox, oz) {
  return {
    x: ox + x * cellSize,
    z: oz + y * cellSize,
  };
}

export function cellFromWorld(wx, wz, cellSize, ox, oz, map) {
  const x = Math.round((wx - ox) / cellSize);
  const y = Math.round((wz - oz) / cellSize);
  if (!inBounds(map, x, y)) return null;
  return { x, y };
}
