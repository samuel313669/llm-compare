// Dynamic Routing & Weighted Pathfinding Engine
// Handles:
// - Weighted Dijkstra backward from all Exits (accounting for Legacy Link & Protocol Downgrade slower speed)
// - Per-entrance shortest-time routes & target exit resolution
// - Route preview before confirming node isolation or protocol downgrade
// - Strict connectivity protection (rejecting any block that leaves an entrance or active ground enemy stranded)
// - Flood Swarm side-approach pathing to attack isolated Exchange Nodes from an accessible adjacent tile

import { TERRAIN_CATALOG } from '../data/catalog.js';
import { MAPS } from '../data/maps.js';

const DIRS = [
  [0, 1],  // South (preferred slightly on exact ties for clean straight paths)
  [0, -1], // North
  [1, 0],  // East
  [-1, 0]  // West
];

export function tileKey(col, row) {
  return `${col},${row}`;
}

export function gridToWorld(mapDef, col, row, y = 0) {
  const wx = col - (mapDef.cols - 1) * 0.5;
  const wz = row - (mapDef.rows - 1) * 0.5;
  return [wx, y, wz];
}

export function worldToGrid(mapDef, wx, wz) {
  const col = Math.round(wx + (mapDef.cols - 1) * 0.5);
  const row = Math.round(wz + (mapDef.rows - 1) * 0.5);
  return { col, row };
}

export function parseMapTiles(mapDef) {
  const tiles = [];
  const byKey = new Map();
  for (let r = 0; r < mapDef.rows; r++) {
    const line = mapDef.grid[r];
    const rowArr = [];
    for (let c = 0; c < mapDef.cols; c++) {
      const ch = line[c] || '.';
      let baseType = ch;
      let entranceId = null;
      let exitId = null;
      if (ch === 'A' || ch === 'B' || ch === 'C') {
        baseType = 'ENT';
        entranceId = ch;
      } else if (ch === 'X' || ch === 'Y') {
        baseType = 'EXIT';
        exitId = ch;
      }
      const nodeMeta = mapDef.nodes.find((n) => n.col === c && n.row === r) || null;
      const tile = {
        col: c,
        row: r,
        key: tileKey(c, r),
        raw: ch,
        type: baseType,
        entranceId,
        exitId,
        nodeId: nodeMeta ? nodeMeta.id : null,
        nodeName: nodeMeta ? nodeMeta.name : null,
        nodeDesc: nodeMeta ? nodeMeta.desc : null,
        isolated: false,
        bypassCooldown: 0,
        downgradeTimer: 0,
        bossLockTimer: 0,
        bossLockKind: null, // 'blackhole' | 'sabotage'
        isolatorItem: null  // { hp, maxHp, timer, maxTimer }
      };
      rowArr.push(tile);
      byKey.set(tile.key, tile);
    }
    tiles.push(rowArr);
  }
  return { tiles, byKey };
}

export function isWalkableRoadType(type) {
  return type === 'L' || type === 'O' || type === 'N' || type === 'ENT' || type === 'EXIT';
}

/**
 * Computes traversal cost of stepping through a tile, given optional hypothetical overrides:
 * overrides = {
 *   extraBlockedKeys: Set<string>,
 *   extraOpenKeys: Set<string>,
 *   extraDowngradeKeys: Set<string>
 * }
 */
export function getTileStepCost(tile, overrides = null) {
  if (!tile || !isWalkableRoadType(tile.type)) return Infinity;
  const k = tile.key;

  if (overrides?.extraBlockedKeys?.has(k)) return Infinity;
  const forcedOpen = overrides?.extraOpenKeys?.has(k);

  if (!forcedOpen) {
    if (tile.type === 'N' && tile.isolated) return Infinity;
    if (tile.bossLockTimer > 0) return Infinity;
  }

  const isLegacy =
    tile.type === 'O' ||
    tile.downgradeTimer > 0 ||
    Boolean(overrides?.extraDowngradeKeys?.has(k));

  return isLegacy ? TERRAIN_CATALOG.O.pathCost : 1.0;
}

export function getTileSpeedMultiplier(tile) {
  if (!tile) return 1.0;
  if (tile.type === 'O' || tile.downgradeTimer > 0) {
    return TERRAIN_CATALOG.O.speedFactor;
  }
  return 1.0;
}

/**
 * Runs backward Dijkstra from all Exit tiles on the map.
 * Returns {
 *   dist: Float64Array (rows * cols),
 *   nextCol: Int16Array,
 *   nextRow: Int16Array,
 *   targetExit: Array<string|null>
 * }
 */
export function computeFlowField(mapDef, tiles, overrides = null) {
  const cols = mapDef.cols;
  const rows = mapDef.rows;
  const total = cols * rows;
  const dist = new Float64Array(total);
  dist.fill(Infinity);
  const nextCol = new Int16Array(total).fill(-1);
  const nextRow = new Int16Array(total).fill(-1);
  const targetExit = new Array(total).fill(null);
  const visited = new Uint8Array(total);

  // Simple binary-heap or array priority queue (total <= 165 tiles, ultra-fast!)
  const pq = [];
  const push = (idx, d) => {
    pq.push({ idx, d });
  };

  for (const ex of mapDef.exits) {
    const idx = ex.row * cols + ex.col;
    dist[idx] = 0;
    nextCol[idx] = ex.col;
    nextRow[idx] = ex.row;
    targetExit[idx] = ex.id;
    push(idx, 0);
  }

  while (pq.length > 0) {
    let bestPos = 0;
    for (let i = 1; i < pq.length; i++) {
      if (pq[i].d < pq[bestPos].d) bestPos = i;
    }
    const cur = pq[bestPos];
    pq[bestPos] = pq[pq.length - 1];
    pq.pop();

    const u = cur.idx;
    if (visited[u]) continue;
    visited[u] = 1;

    const ur = Math.floor(u / cols);
    const uc = u - ur * cols;
    const uTile = tiles[ur][uc];
    const uHalfCost = getTileStepCost(uTile, overrides) * 0.5;
    if (!Number.isFinite(uHalfCost)) continue;

    for (let di = 0; di < DIRS.length; di++) {
      const vc = uc + DIRS[di][0];
      const vr = ur + DIRS[di][1];
      if (vc < 0 || vc >= cols || vr < 0 || vr >= rows) continue;
      const vIdx = vr * cols + vc;
      if (visited[vIdx]) continue;
      const vTile = tiles[vr][vc];
      const vStep = getTileStepCost(vTile, overrides);
      if (!Number.isFinite(vStep)) continue;

      // Edge cost averages half of u + half of v, with tiny directional tie-break for crisp deterministic straight segments
      const turnBias = (nextCol[u] - uc === uc - vc && nextRow[u] - ur === ur - vr) ? 0 : 0.0015;
      const nd = dist[u] + uHalfCost + vStep * 0.5 + turnBias;
      if (nd + 1e-9 < dist[vIdx]) {
        dist[vIdx] = nd;
        nextCol[vIdx] = uc;
        nextRow[vIdx] = ur;
        targetExit[vIdx] = targetExit[u];
        push(vIdx, nd);
      }
    }
  }

  return { cols, rows, dist, nextCol, nextRow, targetExit };
}

export function tracePathFromTile(flow, startCol, startRow, maxSteps = 220) {
  const { cols, rows, dist, nextCol, nextRow, targetExit } = flow;
  if (startCol < 0 || startCol >= cols || startRow < 0 || startRow >= rows) return null;
  const startIdx = startRow * cols + startCol;
  if (!Number.isFinite(dist[startIdx])) return null;

  const path = [{ col: startCol, row: startRow }];
  let c = startCol;
  let r = startRow;
  for (let step = 0; step < maxSteps; step++) {
    const idx = r * cols + c;
    const nc = nextCol[idx];
    const nr = nextRow[idx];
    if (nc < 0 || (nc === c && nr === r)) break;
    path.push({ col: nc, row: nr });
    c = nc;
    r = nr;
  }
  return {
    points: path,
    signature: path.map((p) => `${p.col},${p.row}`).join('->'),
    cost: dist[startIdx],
    exitId: targetExit[startIdx]
  };
}

export function computeEntranceRoutes(mapDef, flow) {
  const routes = {};
  for (const ent of mapDef.entrances) {
    routes[ent.id] = tracePathFromTile(flow, ent.col, ent.row);
  }
  return routes;
}

/**
 * Validates whether blocking `blockedKeys` (Set<string>) preserves connectivity
 * for ALL map entrances AND all active ground enemies!
 * Returns {
 *   allowed: boolean,
 *   flow,
 *   routes,
 *   blockedEntrances: string[],
 *   strandedEnemies: Array<{ id, col, row }>,
 *   changedEntrances: Array<{ id, name, oldExit, newExit, oldLen, newLen }>
 * }
 */
export function evaluateRoutingChange(mapDef, tiles, currentRoutes, groundEnemies = [], overrides = null) {
  const hypoFlow = computeFlowField(mapDef, tiles, overrides);
  const hypoRoutes = computeEntranceRoutes(mapDef, hypoFlow);

  const blockedEntrances = [];
  for (const ent of mapDef.entrances) {
    if (!hypoRoutes[ent.id]) {
      blockedEntrances.push(ent.id);
    }
  }

  const strandedEnemies = [];
  for (const e of groundEnemies) {
    if (e.dead || e.flying) continue;
    const idx = e.tileRow * mapDef.cols + e.tileCol;
    if (!Number.isFinite(hypoFlow.dist[idx])) {
      // Also check if enemy's immediate next tile is still reachable so an enemy standing right on a newly isolated node isn't trapped
      let hasEscape = false;
      for (const [dc, dr] of DIRS) {
        const nc = e.tileCol + dc;
        const nr = e.tileRow + dr;
        if (nc >= 0 && nc < mapDef.cols && nr >= 0 && nr < mapDef.rows) {
          if (Number.isFinite(hypoFlow.dist[nr * mapDef.cols + nc])) {
            hasEscape = true;
            break;
          }
        }
      }
      if (!hasEscape) {
        strandedEnemies.push({ id: e.id, col: e.tileCol, row: e.tileRow });
      }
    }
  }

  const allowed = blockedEntrances.length === 0 && strandedEnemies.length === 0;
  const changedEntrances = [];
  if (allowed && currentRoutes) {
    for (const ent of mapDef.entrances) {
      const prev = currentRoutes[ent.id];
      const next = hypoRoutes[ent.id];
      if (prev && next && prev.signature !== next.signature) {
        changedEntrances.push({
          id: ent.id,
          name: ent.name,
          color: ent.color,
          oldExit: prev.exitId,
          newExit: next.exitId,
          oldLen: prev.points.length,
          newLen: next.points.length,
          oldCost: prev.cost,
          newCost: next.cost
        });
      }
    }
  }

  return {
    allowed,
    flow: hypoFlow,
    routes: hypoRoutes,
    blockedEntrances,
    strandedEnemies,
    changedEntrances
  };
}

/**
 * Finds shortest path on currently walkable tiles from `(startCol, startRow)` to ANY walkable tile
 * orthogonally adjacent to an isolated Exchange Node `(nodeCol, nodeRow)`, used by Flood Swarm (洪泛团).
 */
export function findApproachPathToIsolatedNode(mapDef, tiles, startCol, startRow, nodeCol, nodeRow) {
  const cols = mapDef.cols;
  const rows = mapDef.rows;
  const goals = new Set();
  for (const [dc, dr] of DIRS) {
    const gc = nodeCol + dc;
    const gr = nodeRow + dr;
    if (gc < 0 || gc >= cols || gr < 0 || gr >= rows) continue;
    if (Number.isFinite(getTileStepCost(tiles[gr][gc]))) {
      goals.add(tileKey(gc, gr));
    }
  }
  if (goals.size === 0) return null;
  const startKey = tileKey(startCol, startRow);
  if (goals.has(startKey)) {
    return [{ col: startCol, row: startRow }];
  }

  const queue = [{ col: startCol, row: startRow }];
  const parent = new Map([[startKey, null]]);
  while (queue.length > 0) {
    const cur = queue.shift();
    const ck = tileKey(cur.col, cur.row);
    for (const [dc, dr] of DIRS) {
      const nc = cur.col + dc;
      const nr = cur.row + dr;
      if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
      const nk = tileKey(nc, nr);
      if (parent.has(nk)) continue;
      if (!Number.isFinite(getTileStepCost(tiles[nr][nc]))) continue;
      parent.set(nk, cur);
      if (goals.has(nk)) {
        const path = [{ col: nc, row: nr }];
        let p = cur;
        while (p) {
          path.push(p);
          p = parent.get(tileKey(p.col, p.row));
        }
        path.reverse();
        return path;
      }
      queue.push({ col: nc, row: nr });
    }
  }
  return null;
}

/**
 * Built-in topology verification for all 3 maps against Section 3.2.1:
 * - All entrances connected in default open state.
 * - Isolating any single Exchange Node (while others are open) keeps all entrances connected,
 *   reroutes >= 1 entrance, and the changed route differs by >= 4 tiles (genuine alternate branch, never a 1-tile sidestep).
 * - At least one Exchange Node per map simultaneously reroutes >= 2 entrances.
 */
export function validateAllMaps() {
  const report = {};
  for (const [mapId, mapDef] of Object.entries(MAPS)) {
    const { tiles } = parseMapTiles(mapDef);
    const baseFlow = computeFlowField(mapDef, tiles);
    const baseRoutes = computeEntranceRoutes(mapDef, baseFlow);

    for (const ent of mapDef.entrances) {
      if (!baseRoutes[ent.id]) {
        throw new Error(`Map ${mapId}: Entrance ${ent.id} disconnected in default state!`);
      }
    }

    let maxMultiEntranceShift = 0;
    const nodeChecks = [];

    for (const node of mapDef.nodes) {
      const evalRes = evaluateRoutingChange(mapDef, tiles, baseRoutes, [], {
        extraBlockedKeys: new Set([tileKey(node.col, node.row)])
      });
      if (!evalRes.allowed) {
        throw new Error(`Map ${mapId}: Single node ${node.id} (${node.name}) isolation disconnects an entrance!`);
      }
      const changedCount = evalRes.changedEntrances.length;
      if (changedCount === 0) {
        throw new Error(`Map ${mapId}: Single node ${node.id} (${node.name}) isolation did not reroute any entrance!`);
      }
      maxMultiEntranceShift = Math.max(maxMultiEntranceShift, changedCount);

      // Verify genuine corridor change (symmetric difference of tile sets >= 5 tiles, never a 1-tile sidestep)
      let maxDiffTiles = 0;
      for (const ch of evalRes.changedEntrances) {
        const oldSet = new Set(baseRoutes[ch.id].points.map((p) => tileKey(p.col, p.row)));
        const newSet = new Set(evalRes.routes[ch.id].points.map((p) => tileKey(p.col, p.row)));
        let symDiff = 0;
        for (const k of oldSet) if (!newSet.has(k)) symDiff++;
        for (const k of newSet) if (!oldSet.has(k)) symDiff++;
        maxDiffTiles = Math.max(maxDiffTiles, symDiff);
      }
      if (maxDiffTiles < 5) {
        throw new Error(`Map ${mapId}: Node ${node.id} reroute symmetric tile diff too small (${maxDiffTiles})!`);
      }

      nodeChecks.push({
        nodeId: node.id,
        name: node.name,
        changedEntrances: evalRes.changedEntrances.map((c) => `${c.id}(${c.oldExit}->${c.newExit})`),
        maxDiffTiles
      });
    }

    if (maxMultiEntranceShift < 2) {
      throw new Error(`Map ${mapId}: Must have at least one node whose isolation changes >= 2 entrances!`);
    }

    report[mapId] = { ok: true, maxMultiEntranceShift, nodeChecks };
  }
  return report;
}
