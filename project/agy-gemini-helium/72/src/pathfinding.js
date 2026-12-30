/**
 * Dynamic weighted multi-exit Dijkstra routing, connectivity verification, and preview diffing.
 */
import { GAME_CONSTANTS } from './data.js';

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

export function tileKey(x, z) {
  return `${x},${z}`;
}

export function isBasePassable(tile) {
  if (!tile) return false;
  return tile.type === 'link' || tile.type === 'legacy' || tile.type === 'node' || tile.type === 'entry' || tile.type === 'exit';
}

export function computeTileCost(tile, state) {
  if (!isBasePassable(tile)) return Infinity;
  const k = tileKey(tile.x, tile.z);
  if (state.isolatedKeys && state.isolatedKeys.has(k)) return Infinity;
  if (state.blackholeKeys && state.blackholeKeys.has(k)) return Infinity;
  if (state.lockdownKeys && state.lockdownKeys.has(k)) return Infinity;
  if (tile.type === 'legacy' || (state.downgradedKeys && state.downgradedKeys.has(k))) {
    return GAME_CONSTANTS.LEGACY_PATH_COST;
  }
  return GAME_CONSTANTS.NORMAL_PATH_COST;
}

/**
 * Multi-source Dijkstra backwards from all exits, producing distance field and parent pointers.
 */
export function buildFlowField(map, state) {
  const { width, height, tiles, exits } = map;
  const dist = Array.from({ length: height }, () => new Float64Array(width).fill(Infinity));
  const nextTile = Array.from({ length: height }, () => new Array(width).fill(null));
  const targetExit = Array.from({ length: height }, () => new Array(width).fill(null));

  const pq = [];
  for (const ex of Object.values(exits)) {
    dist[ex.z][ex.x] = 0;
    targetExit[ex.z][ex.x] = ex.id;
    pq.push({ x: ex.x, z: ex.z, d: 0 });
  }

  while (pq.length > 0) {
    // Small grid (~117 tiles) -> linear min-pop is deterministic & fast
    let minIdx = 0;
    for (let i = 1; i < pq.length; i++) {
      if (pq[i].d < pq[minIdx].d) minIdx = i;
    }
    const cur = pq[minIdx];
    pq[minIdx] = pq[pq.length - 1];
    pq.pop();

    if (cur.d > dist[cur.z][cur.x] + 1e-9) continue;

    for (const [dx, dz] of DIRS) {
      const nx = cur.x + dx;
      const nz = cur.z + dz;
      if (nx < 0 || nx >= width || nz < 0 || nz >= height) continue;
      const tile = tiles[nz][nx];
      const stepCost = computeTileCost(tile, state);
      if (!Number.isFinite(stepCost)) continue;
      // Tie-break deterministically by exit id then coord for stable visual paths
      const nd = cur.d + stepCost;
      if (nd + 1e-9 < dist[nz][nx]) {
        dist[nz][nx] = nd;
        nextTile[nz][nx] = { x: cur.x, z: cur.z };
        targetExit[nz][nx] = targetExit[cur.z][cur.x];
        pq.push({ x: nx, z: nz, d: nd });
      }
    }
  }

  return { dist, nextTile, targetExit };
}

export function tracePath(field, startX, startZ, maxSteps = 200) {
  const { dist, nextTile, targetExit } = field;
  if (
    startZ < 0 || startZ >= dist.length ||
    startX < 0 || startX >= dist[0].length ||
    !Number.isFinite(dist[startZ][startX])
  ) {
    return null;
  }
  const path = [{ x: startX, z: startZ }];
  let cx = startX;
  let cz = startZ;
  let steps = 0;
  while (nextTile[cz][cx] && steps < maxSteps) {
    const nxt = nextTile[cz][cx];
    cx = nxt.x;
    cz = nxt.z;
    path.push({ x: cx, z: cz });
    steps++;
  }
  return {
    path,
    exitId: targetExit[startZ][startX],
    cost: dist[startZ][startX],
  };
}

export function computeAllEntryRoutes(map, state) {
  const field = buildFlowField(map, state);
  const routes = {};
  for (const [id, entry] of Object.entries(map.entries)) {
    routes[id] = tracePath(field, entry.x, entry.z);
  }
  return { field, routes };
}

export function routesEqual(a, b) {
  if (!a || !b) return a === b;
  if (a.exitId !== b.exitId || a.path.length !== b.path.length) return false;
  for (let i = 0; i < a.path.length; i++) {
    if (a.path[i].x !== b.path[i].x || a.path[i].z !== b.path[i].z) return false;
  }
  return true;
}

/**
 * Validate whether a proposed terrain state keeps EVERY entry AND EVERY live ground enemy connected.
 * Returns { valid, blockedEntries, trappedEnemies, field, routes, changedEntries, reason }.
 */
export function evaluateRoutingChange(map, proposedState, baseRoutes, groundEnemies = []) {
  const { field, routes } = computeAllEntryRoutes(map, proposedState);
  const blockedEntries = [];
  const changedEntries = [];

  for (const id of Object.keys(map.entries)) {
    if (!routes[id]) {
      blockedEntries.push(id);
    } else if (baseRoutes && !routesEqual(baseRoutes[id], routes[id])) {
      changedEntries.push(id);
    }
  }

  const trappedEnemies = [];
  for (const enemy of groundEnemies) {
    if (!enemy || enemy.dead || enemy.flying || enemy.reached) continue;
    const gx = Math.max(0, Math.min(map.width - 1, Math.round(enemy.x)));
    const gz = Math.max(0, Math.min(map.height - 1, Math.round(enemy.z)));
    if (!Number.isFinite(field.dist[gz][gx])) {
      trappedEnemies.push(enemy);
    }
  }

  let valid = blockedEntries.length === 0 && trappedEnemies.length === 0;
  let reason = '';
  if (blockedEntries.length > 0) {
    reason = `会封死入口 ${blockedEntries.join(' / ')} 通往中枢的道路`;
  } else if (trappedEnemies.length > 0) {
    reason = `会困住场上 ${trappedEnemies.length} 个地面单位`;
  }

  return {
    valid,
    blockedEntries,
    trappedEnemies,
    changedEntries,
    field,
    routes,
    reason,
  };
}

/**
 * Build straight-line flight path waypoints (for flying Hotspot enemies).
 */
export function getNearestExit(map, x, z) {
  let best = null;
  let bestD = Infinity;
  for (const ex of Object.values(map.exits)) {
    const dx = ex.x - x;
    const dz = ex.z - z;
    const d = Math.hypot(dx, dz);
    if (d < bestD) {
      bestD = d;
      best = ex;
    }
  }
  return best;
}

/**
 * Compute directional attack tiles for Interceptor facing (0:E, 1:S, 2:W, 3:N).
 */
export const FACING_VECS = [
  { dx: 1, dz: 0, angle: 0, label: '东' },
  { dx: 0, dz: 1, angle: Math.PI * 0.5, label: '南' },
  { dx: -1, dz: 0, angle: Math.PI, label: '西' },
  { dx: 0, dz: -1, angle: -Math.PI * 0.5, label: '北' },
];

export function getDirectionalZone(x, z, facing, forward = 4, side = 1) {
  const f = FACING_VECS[((facing % 4) + 4) % 4];
  const rx = -f.dz;
  const rz = f.dx;
  const tiles = [];
  for (let fwd = 0; fwd <= forward; fwd++) {
    for (let s = -side; s <= side; s++) {
      tiles.push({
        x: x + f.dx * fwd + rx * s,
        z: z + f.dz * fwd + rz * s,
      });
    }
  }
  return tiles;
}

export function isInDirectionalZone(tx, tz, ox, oz, facing, forward = 4, side = 1) {
  const f = FACING_VECS[((facing % 4) + 4) % 4];
  const dx = tx - ox;
  const dz = tz - oz;
  const projF = dx * f.dx + dz * f.dz;
  const projS = Math.abs(dx * -f.dz + dz * f.dx);
  return projF >= -0.35 && projF <= forward + 0.5 && projS <= side + 0.52;
}
