// 网格寻路、动态加权 Dijkstra、改道差异比对与全图连通性校验

const DIRS = [
  { dx: 0, dz: 1 },
  { dx: 1, dz: 0 },
  { dx: -1, dz: 0 },
  { dx: 0, dz: -1 },
];

export function tileKey(x, z) {
  return `${x},${z}`;
}

export function isBaseWalkableChar(ch) {
  return ch === 'L' || ch === 'G' || ch === 'N' || ch === 'A' || ch === 'B' || ch === 'C' || ch === 'X' || ch === 'Y';
}

export function getTileSpeed(map, x, z, blockedSet, downgradeSet) {
  if (x < 0 || z < 0 || x >= map.cols || z >= map.rows) return 0;
  const key = tileKey(x, z);
  if (blockedSet && blockedSet.has(key)) return 0;
  const ch = map.grid[z][x];
  if (!isBaseWalkableChar(ch)) return 0;
  if (ch === 'G' || (downgradeSet && downgradeSet.has(key))) {
    return 0.48;
  }
  return 1.0;
}

export function findShortestPathToExits(map, startX, startZ, blockedSet, downgradeSet) {
  const w = map.cols;
  const h = map.rows;
  const total = w * h;
  const dist = new Float64Array(total);
  const prev = new Int32Array(total);
  const visited = new Uint8Array(total);
  dist.fill(1e15);
  prev.fill(-1);

  const startIdx = startZ * w + startX;
  if (getTileSpeed(map, startX, startZ, blockedSet, downgradeSet) <= 0) {
    return { reachable: false, cost: Infinity, exitKey: null, path: [] };
  }
  dist[startIdx] = 0;

  const exitCoords = new Map();
  for (const [ek, ev] of Object.entries(map.exits)) {
    exitCoords.set(ev.z * w + ev.x, ek);
  }

  // 17x11 = 187 nodes, simple linear min-scan priority queue is blazing fast and 100% deterministic
  const active = [startIdx];
  while (active.length > 0) {
    let bestPos = 0;
    let bestDist = dist[active[0]];
    for (let i = 1; i < active.length; i++) {
      const d = dist[active[i]];
      if (d < bestDist) {
        bestDist = d;
        bestPos = i;
      }
    }
    const u = active[bestPos];
    active[bestPos] = active[active.length - 1];
    active.pop();

    if (visited[u]) continue;
    visited[u] = 1;

    if (exitCoords.has(u)) {
      const path = [];
      let cur = u;
      while (cur !== -1) {
        path.push({ x: cur % w, z: Math.floor(cur / w) });
        cur = prev[cur];
      }
      path.reverse();
      return {
        reachable: true,
        cost: dist[u],
        exitKey: exitCoords.get(u),
        path,
      };
    }

    const ux = u % w;
    const uz = Math.floor(u / w);
    for (let d = 0; d < 4; d++) {
      const vx = ux + DIRS[d].dx;
      const vz = uz + DIRS[d].dz;
      const sp = getTileSpeed(map, vx, vz, blockedSet, downgradeSet);
      if (sp <= 0) continue;
      const v = vz * w + vx;
      if (visited[v]) continue;
      const nd = dist[u] + 1.0 / sp;
      if (nd < dist[v] - 1e-9) {
        dist[v] = nd;
        prev[v] = u;
        active.push(v);
      }
    }
  }

  return { reachable: false, cost: Infinity, exitKey: null, path: [] };
}

export function findShortestPathToTarget(map, startX, startZ, targetX, targetZ, blockedSet, downgradeSet) {
  const w = map.cols;
  const h = map.rows;
  const total = w * h;
  const dist = new Float64Array(total);
  const prev = new Int32Array(total);
  const visited = new Uint8Array(total);
  dist.fill(1e15);
  prev.fill(-1);

  if (getTileSpeed(map, startX, startZ, blockedSet, downgradeSet) <= 0) return null;
  if (getTileSpeed(map, targetX, targetZ, blockedSet, downgradeSet) <= 0) return null;

  const startIdx = startZ * w + startX;
  const goalIdx = targetZ * w + targetX;
  dist[startIdx] = 0;
  const active = [startIdx];

  while (active.length > 0) {
    let bestPos = 0;
    let bestDist = dist[active[0]];
    for (let i = 1; i < active.length; i++) {
      const d = dist[active[i]];
      if (d < bestDist) {
        bestDist = d;
        bestPos = i;
      }
    }
    const u = active[bestPos];
    active[bestPos] = active[active.length - 1];
    active.pop();
    if (visited[u]) continue;
    visited[u] = 1;

    if (u === goalIdx) {
      const path = [];
      let cur = u;
      while (cur !== -1) {
        path.push({ x: cur % w, z: Math.floor(cur / w) });
        cur = prev[cur];
      }
      path.reverse();
      return { cost: dist[u], path };
    }

    const ux = u % w;
    const uz = Math.floor(u / w);
    for (let d = 0; d < 4; d++) {
      const vx = ux + DIRS[d].dx;
      const vz = uz + DIRS[d].dz;
      const sp = getTileSpeed(map, vx, vz, blockedSet, downgradeSet);
      if (sp <= 0) continue;
      const v = vz * w + vx;
      if (visited[v]) continue;
      const nd = dist[u] + 1.0 / sp;
      if (nd < dist[v] - 1e-9) {
        dist[v] = nd;
        prev[v] = u;
        active.push(v);
      }
    }
  }
  return null;
}

export function computeAllEntryRoutes(map, blockedSet, downgradeSet) {
  const routes = {};
  for (const [ek, entry] of Object.entries(map.entries)) {
    routes[ek] = findShortestPathToExits(map, entry.x, entry.z, blockedSet, downgradeSet);
  }
  return routes;
}

export function pathsEqual(p1, p2) {
  if (!p1 || !p2 || p1.length !== p2.length) return false;
  for (let i = 0; i < p1.length; i++) {
    if (p1[i].x !== p2[i].x || p1[i].z !== p2[i].z) return false;
  }
  return true;
}

/**
 * 校验额外封锁一格（节点隔离 / 黑洞 / 运维环锁死）是否仍保持所有入口及所有存活地面敌人连通。
 */
export function evaluateBlockConnectivity(map, currentBlockedSet, downgradeSet, extraBlockKey, currentRoutes, liveEnemies) {
  const nextBlocked = new Set(currentBlockedSet);
  if (extraBlockKey) nextBlocked.add(extraBlockKey);

  // 1. 校验各入口是否仍可到达出口
  const nextRoutes = computeAllEntryRoutes(map, nextBlocked, downgradeSet);
  const changedEntries = [];
  for (const [ek, res] of Object.entries(nextRoutes)) {
    if (!res.reachable) {
      return {
        ok: false,
        reason: `封堵此处将导致「${map.entries[ek].label}」无路可走`,
        blockedEntryKey: ek,
        blockedTileKey: extraBlockKey,
        nextRoutes,
        changedEntries: [],
      };
    }
    if (currentRoutes && currentRoutes[ek] && !pathsEqual(currentRoutes[ek].path, res.path)) {
      changedEntries.push(ek);
    }
  }

  // 2. 校验场上每个存活的地面敌人是否仍有通路
  if (liveEnemies) {
    for (const enemy of liveEnemies) {
      if (!enemy.alive || enemy.flying) continue;
      let cx = Math.round(enemy.x);
      let cz = Math.round(enemy.z);
      const ek = tileKey(cx, cz);

      if (extraBlockKey && ek === extraBlockKey) {
        // 如果敌人在待隔离节点格子内，检查是否有可平滑退回的相邻可通行格
        let foundEscape = false;
        let bestEscape = null;
        let bestDist = Infinity;
        for (const d of DIRS) {
          const nx = cx + d.dx;
          const nz = cz + d.dz;
          if (getTileSpeed(map, nx, nz, nextBlocked, downgradeSet) > 0) {
            const check = findShortestPathToExits(map, nx, nz, nextBlocked, downgradeSet);
            if (check.reachable) {
              const distToEnemy = Math.hypot(enemy.x - nx, enemy.z - nz);
              if (distToEnemy < bestDist) {
                bestDist = distToEnemy;
                bestEscape = { x: nx, z: nz };
                foundEscape = true;
              }
            }
          }
        }
        if (!foundEscape) {
          return {
            ok: false,
            reason: `封堵此处将困住节点上的地面单位（${enemy.name}）`,
            blockedEnemyId: enemy.id,
            blockedTileKey: extraBlockKey,
            nextRoutes,
            changedEntries: [],
          };
        }
      } else {
        const res = findShortestPathToExits(map, cx, cz, nextBlocked, downgradeSet);
        if (!res.reachable) {
          return {
            ok: false,
            reason: `封堵此处将困住「${enemy.name}」使其无法抵达核心`,
            blockedEnemyId: enemy.id,
            blockedTileKey: extraBlockKey,
            nextRoutes,
            changedEntries: [],
          };
        }
      }
    }
  }

  return {
    ok: true,
    reason: '',
    nextRoutes,
    changedEntries,
  };
}
