import { TILE, OLD_LINK_PATH_COST } from '../data/defs.js';

const DIRS = [
  [0, 1],  // South (preferred slightly on tie for smooth forward flow)
  [1, 0],  // East
  [-1, 0], // West
  [0, -1], // North
];

export function tileKey(x, z) {
  return `${x},${z}`;
}

export function isBasePassable(tileType) {
  return (
    tileType === TILE.LINK ||
    tileType === TILE.OLD_LINK ||
    tileType === TILE.NODE ||
    tileType === TILE.ENTRY ||
    tileType === TILE.EXIT
  );
}

/**
 * Multi-exit weighted Dijkstra from all exits backwards.
 * Produces dist[z][x], nextCell[z][x], and targetExit[z][x] for every reachable cell.
 * Guarantees deterministic tie-breaking and accounts for:
 *  - blockedSet: isolated nodes, Boss blackholes, Boss locked ring segments
 *  - downgradedSet: temporary Protocol Downgrade link tiles (treated as OLD_LINK cost)
 */
export function computeFlowField(map, blockedSet = new Set(), downgradedSet = new Set()) {
  const { cols, rows, tiles, exits } = map;
  const dist = Array.from({ length: rows }, () => new Float64Array(cols).fill(Infinity));
  const nextCell = Array.from({ length: rows }, () => new Array(cols).fill(null));
  const targetExit = Array.from({ length: rows }, () => new Array(cols).fill(null));

  // Small binary min-heap for deterministic fast Dijkstra
  const heap = [];
  const push = (item) => {
    heap.push(item);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p].d <= heap[i].d) break;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length > 0) {
      heap[0] = last;
      let i = 0;
      const n = heap.length;
      while (true) {
        let s = i;
        const l = i * 2 + 1;
        const r = i * 2 + 2;
        if (l < n && heap[l].d < heap[s].d) s = l;
        if (r < n && heap[r].d < heap[s].d) s = r;
        if (s === i) break;
        [heap[i], heap[s]] = [heap[s], heap[i]];
        i = s;
      }
    }
    return top;
  };

  for (const exitId of Object.keys(exits).sort()) {
    const ex = exits[exitId];
    dist[ex.z][ex.x] = 0;
    targetExit[ex.z][ex.x] = exitId;
    push({ x: ex.x, z: ex.z, d: 0, exitId });
  }

  while (heap.length > 0) {
    const cur = pop();
    if (cur.d > dist[cur.z][cur.x] + 1e-9) continue;

    for (const [dx, dz] of DIRS) {
      const nx = cur.x + dx;
      const nz = cur.z + dz;
      if (nx < 0 || nx >= cols || nz < 0 || nz >= rows) continue;
      const tt = tiles[nz][nx];
      if (!isBasePassable(tt)) continue;
      const k = tileKey(nx, nz);
      if (blockedSet.has(k)) continue;

      // Step cost is the traversal cost of entering/leaving cell (nx, nz)
      const isOld = tt === TILE.OLD_LINK || downgradedSet.has(k);
      const stepCost = isOld ? OLD_LINK_PATH_COST : 1.0;
      // Tiny deterministic tie-breaker favoring exits in stable order & cleaner straight runs
      const nd = cur.d + stepCost;
      if (nd + 1e-6 < dist[nz][nx]) {
        dist[nz][nx] = nd;
        nextCell[nz][nx] = { x: cur.x, z: cur.z };
        targetExit[nz][nx] = cur.exitId;
        push({ x: nx, z: nz, d: nd, exitId: cur.exitId });
      }
    }
  }

  return { dist, nextCell, targetExit };
}

/**
 * Extract ordered path of {x, z} from start tile to an exit using a precomputed flowField.
 * Returns null if unreachable.
 */
export function tracePathFromField(flowField, startX, startZ, maxSteps = 200) {
  if (!Number.isFinite(flowField.dist[startZ]?.[startX])) return null;
  const path = [{ x: startX, z: startZ }];
  let cx = startX;
  let cz = startZ;
  let steps = 0;
  while (steps < maxSteps) {
    const nxt = flowField.nextCell[cz][cx];
    if (!nxt) break;
    path.push({ x: nxt.x, z: nxt.z });
    cx = nxt.x;
    cz = nxt.z;
    steps++;
  }
  return {
    path,
    exitId: flowField.targetExit[startZ][startX],
    cost: flowField.dist[startZ][startX],
  };
}

/**
 * Compute all entry routes for a given blockedSet & downgradedSet.
 */
export function computeEntryRoutes(map, blockedSet = new Set(), downgradedSet = new Set()) {
  const field = computeFlowField(map, blockedSet, downgradedSet);
  const routes = {};
  for (const entryId of Object.keys(map.entries).sort()) {
    const e = map.entries[entryId];
    routes[entryId] = tracePathFromField(field, e.x, e.z);
  }
  return { field, routes };
}

/**
 * Validate whether applying newBlockedSet keeps EVERY entry AND EVERY active ground enemy connected to an exit.
 * Returns { valid, field, routes, blockedEntries, blockedEnemyPos }
 */
export function validateConnectivity(map, newBlockedSet, downgradedSet, groundEnemies = []) {
  const { field, routes } = computeEntryRoutes(map, newBlockedSet, downgradedSet);
  const blockedEntries = [];

  for (const entryId of Object.keys(map.entries).sort()) {
    if (!routes[entryId]) {
      blockedEntries.push({ entryId, ...map.entries[entryId] });
    }
  }

  let blockedEnemy = null;
  for (const en of groundEnemies) {
    if (en.dead || en.flying) continue;
    const gx = Math.round(en.x);
    const gz = Math.round(en.z);
    if (
      gx < 0 ||
      gx >= map.cols ||
      gz < 0 ||
      gz >= map.rows ||
      newBlockedSet.has(tileKey(gx, gz)) ||
      !Number.isFinite(field.dist[gz]?.[gx])
    ) {
      blockedEnemy = { id: en.id, name: en.name, x: gx, z: gz };
      break;
    }
  }

  return {
    valid: blockedEntries.length === 0 && !blockedEnemy,
    field,
    routes,
    blockedEntries,
    blockedEnemy,
  };
}

/**
 * Point-to-point BFS/Dijkstra (used by Flood Swarm seeking passable cell adjacent to an isolated node).
 */
export function findPathToAdjacent(map, startX, startZ, targetX, targetZ, blockedSet, downgradedSet) {
  const { cols, rows, tiles } = map;
  const targets = new Set();
  for (const [dx, dz] of DIRS) {
    const ax = targetX + dx;
    const az = targetZ + dz;
    if (ax < 0 || ax >= cols || az < 0 || az >= rows) continue;
    if (isBasePassable(tiles[az][ax]) && !blockedSet.has(tileKey(ax, az))) {
      targets.add(tileKey(ax, az));
    }
  }
  if (targets.size === 0) return null;

  const dist = Array.from({ length: rows }, () => new Float64Array(cols).fill(Infinity));
  const prev = Array.from({ length: rows }, () => new Array(cols).fill(null));
  const queue = [{ x: startX, z: startZ, d: 0 }];
  dist[startZ][startX] = 0;

  let bestEnd = null;
  while (queue.length > 0) {
    queue.sort((a, b) => a.d - b.d);
    const cur = queue.shift();
    if (cur.d > dist[cur.z][cur.x] + 1e-9) continue;
    if (targets.has(tileKey(cur.x, cur.z))) {
      bestEnd = cur;
      break;
    }
    for (const [dx, dz] of DIRS) {
      const nx = cur.x + dx;
      const nz = cur.z + dz;
      if (nx < 0 || nx >= cols || nz < 0 || nz >= rows) continue;
      const tt = tiles[nz][nx];
      if (!isBasePassable(tt) || blockedSet.has(tileKey(nx, nz))) continue;
      const isOld = tt === TILE.OLD_LINK || downgradedSet.has(tileKey(nx, nz));
      const nd = cur.d + (isOld ? OLD_LINK_PATH_COST : 1.0);
      if (nd + 1e-6 < dist[nz][nx]) {
        dist[nz][nx] = nd;
        prev[nz][nx] = { x: cur.x, z: cur.z };
        queue.push({ x: nx, z: nz, d: nd });
      }
    }
  }

  if (!bestEnd) return null;
  const path = [];
  let cx = bestEnd.x;
  let cz = bestEnd.z;
  while (cx !== startX || cz !== startZ) {
    path.push({ x: cx, z: cz });
    const p = prev[cz][cx];
    if (!p) break;
    cx = p.x;
    cz = p.z;
  }
  path.push({ x: startX, z: startZ });
  path.reverse();
  return path;
}

export function pathsEqual(routeA, routeB) {
  if (!routeA || !routeB) return false;
  if (routeA.exitId !== routeB.exitId) return false;
  if (routeA.path.length !== routeB.path.length) return false;
  for (let i = 0; i < routeA.path.length; i++) {
    if (routeA.path[i].x !== routeB.path[i].x || routeA.path[i].z !== routeB.path[i].z) {
      return false;
    }
  }
  return true;
}

/**
 * Compare two route maps (current vs preview) and return changed entry IDs.
 */
export function diffEntryRoutes(currentRoutes, previewRoutes) {
  const changedEntries = [];
  for (const entryId of Object.keys(currentRoutes)) {
    if (!pathsEqual(currentRoutes[entryId], previewRoutes[entryId])) {
      changedEntries.push(entryId);
    }
  }
  return changedEntries;
}
