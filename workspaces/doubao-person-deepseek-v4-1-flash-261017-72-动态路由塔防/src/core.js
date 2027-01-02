// 地图解析、多出口最短路、改道预览与连通性校验
import { TILE, GRID_COST_OLD, MAP_DEFS, ENTRANCE_ORDER } from './data.js';

export const DIRS = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

export function parseMap(defOrId) {
  const def = typeof defOrId === 'string' ? MAP_DEFS.find((m) => m.id === defOrId) : defOrId;
  if (!def) throw new Error(`未知地图: ${defOrId}`);
  const rows = def.layout.length;
  const cols = def.layout[0].length;
  const tiles = [];
  const entrances = [];
  const exits = [];
  const nodes = [];
  const platforms = [];
  for (let y = 0; y < rows; y++) {
    const line = def.layout[y];
    if (line.length !== cols) throw new Error(`${def.id} 第 ${y} 行宽度不一致: ${line.length} != ${cols}`);
    for (let x = 0; x < cols; x++) {
      const ch = line[x];
      const idx = y * cols + x;
      let type = 'link';
      let nodeId = null;
      let entranceId = null;
      let exitId = null;
      if (ch === '#') type = 'obstacle';
      else if (ch === '.') type = 'platform';
      else if (ch === '-') type = 'link';
      else if (ch === 'o') type = 'old';
      else if (ch === 'A' || ch === 'B' || ch === 'C') {
        type = 'entrance';
        entranceId = ch;
      } else if (ch === 'X' || ch === 'Y') {
        type = 'exit';
        exitId = ch;
      } else if (ch >= '1' && ch <= '9') {
        type = 'node';
        nodeId = Number(ch);
      } else {
        throw new Error(`${def.id} 存在未知字符 '${ch}' (${x},${y})`);
      }
      const tile = {
        idx,
        x,
        y,
        ch,
        type,
        baseType: type,
        nodeId,
        entranceId,
        exitId,
        name:
          nodeId != null
            ? def.nodeNames[nodeId] || `节点 ${nodeId}`
            : entranceId
              ? def.entranceNames[entranceId] || `入口 ${entranceId}`
              : exitId
                ? def.exitNames[exitId] || `核心 ${exitId}`
                : null,
      };
      tiles.push(tile);
      if (type === 'entrance') entrances.push(tile);
      if (type === 'exit') exits.push(tile);
      if (type === 'node') nodes.push(tile);
      if (type === 'platform') platforms.push(tile);
    }
  }
  entrances.sort((a, b) => ENTRANCE_ORDER.indexOf(a.entranceId) - ENTRANCE_ORDER.indexOf(b.entranceId));
  exits.sort((a, b) => a.exitId.localeCompare(b.exitId));
  nodes.sort((a, b) => a.nodeId - b.nodeId);
  return {
    def,
    id: def.id,
    cols,
    rows,
    width: cols * TILE,
    depth: rows * TILE,
    tiles,
    entrances,
    exits,
    nodes,
    platforms,
    nodeByNum: new Map(nodes.map((n) => [n.nodeId, n])),
    entranceById: new Map(entrances.map((n) => [n.entranceId, n])),
    exitById: new Map(exits.map((n) => [n.exitId, n])),
    tileAt(x, y) {
      if (x < 0 || y < 0 || x >= cols || y >= rows) return null;
      return tiles[y * cols + x];
    },
  };
}

export function tileWorldPos(map, tile, y = 0) {
  return {
    x: (tile.x - (map.cols - 1) / 2) * TILE,
    y,
    z: (tile.y - (map.rows - 1) / 2) * TILE,
  };
}

export function cellCenterWorld(map, cell, y = 0) {
  const x = cell % map.cols;
  const yy = Math.floor(cell / map.cols);
  return tileWorldPos(map, { x, y: yy }, y);
}

export function worldToCell(map, wx, wz) {
  const gx = Math.round(wx / TILE + (map.cols - 1) / 2);
  const gy = Math.round(wz / TILE + (map.rows - 1) / 2);
  if (gx < 0 || gy < 0 || gx >= map.cols || gy >= map.rows) return -1;
  return gy * map.cols + gx;
}

export function baseTerrain() {
  return {
    nodesClosed: new Set(),
    extraBlocked: new Set(),
    tempOld: new Set(),
  };
}

export function cloneTerrain(t) {
  return {
    nodesClosed: new Set(t.nodesClosed),
    extraBlocked: new Set(t.extraBlocked),
    tempOld: new Set(t.tempOld),
  };
}

export function isEffectiveOld(map, cell, terrain) {
  const tile = map.tiles[cell];
  if (!tile) return false;
  if (tile.type === 'old') return true;
  if (terrain.tempOld && terrain.tempOld.has(cell)) return true;
  return false;
}

export function cellMoveCost(map, cell, terrain) {
  return isEffectiveOld(map, cell, terrain) ? GRID_COST_OLD : 1;
}

export function isWalkableCell(map, cell, terrain) {
  if (cell < 0 || cell >= map.tiles.length) return false;
  const tile = map.tiles[cell];
  if (!tile) return false;
  switch (tile.baseType) {
    case 'obstacle':
    case 'platform':
      return false;
    case 'node':
      if (terrain.nodesClosed && terrain.nodesClosed.has(cell)) return false;
      if (terrain.extraBlocked && terrain.extraBlocked.has(cell)) return false;
      return true;
    default:
      if (terrain.extraBlocked && terrain.extraBlocked.has(cell)) return false;
      return true;
  }
}

export function neighborsOf(map, cell) {
  const x = cell % map.cols;
  const y = Math.floor(cell / map.cols);
  const out = [];
  for (const [dx, dy] of DIRS) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx >= 0 && ny >= 0 && nx < map.cols && ny < map.rows) out.push(ny * map.cols + nx);
  }
  return out;
}

class MinHeap {
  constructor(compare) {
    this.a = [];
    this.compare = compare;
  }
  push(v) {
    const a = this.a;
    a.push(v);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.compare(a[i], a[p]) < 0) {
        [a[i], a[p]] = [a[p], a[i]];
        i = p;
      } else break;
    }
  }
  pop() {
    const a = this.a;
    if (!a.length) return undefined;
    const top = a[0];
    const last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && this.compare(a[l], a[m]) < 0) m = l;
        if (r < a.length && this.compare(a[r], a[m]) < 0) m = r;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]];
        i = m;
      }
    }
    return top;
  }
  get size() {
    return this.a.length;
  }
}

/**
 * 多出口距离场：所有地面单位共用。
 * dist[cell] 为从该格走到某个出口的代价；next[cell] 为下一格；goal[cell] 为出口 id。
 * 平局时优先排在前面的出口（X 优先于 Y）。
 */
export function computeExitField(map, terrain) {
  const n = map.tiles.length;
  const dist = new Float64Array(n).fill(Infinity);
  const next = new Int32Array(n).fill(-1);
  const goal = new Array(n).fill(null);
  const exitOrder = new Map(map.exits.map((t, i) => [t.exitId, i]));
  const exitCells = new Set(map.exits.map((t) => t.idx));
  const heap = new MinHeap((a, b) => {
    if (a.d !== b.d) return a.d - b.d;
    if (a.g !== b.g) return a.g - b.g;
    return a.c - b.c;
  });
  for (const ex of map.exits) {
    dist[ex.idx] = 0;
    next[ex.idx] = ex.idx;
    goal[ex.idx] = ex.exitId;
    heap.push({ c: ex.idx, d: 0, g: exitOrder.get(ex.exitId) });
  }
  while (heap.size) {
    const cur = heap.pop();
    if (cur.d > dist[cur.c] + 1e-12) continue;
    const curGoal = goal[cur.c];
    const curGoalOrder = exitOrder.get(curGoal);
    const stepCost = cellMoveCost(map, cur.c, terrain);
    for (const prev of neighborsOf(map, cur.c)) {
      if (!isWalkableCell(map, prev, terrain)) continue;
      if (exitCells.has(prev)) continue;
      const nd = cur.d + stepCost;
      if (nd < dist[prev] - 1e-12) {
        dist[prev] = nd;
        next[prev] = cur.c;
        goal[prev] = curGoal;
        heap.push({ c: prev, d: nd, g: curGoalOrder });
      }
    }
  }
  return { dist, next, goal };
}

export function reconstructPath(map, field, startCell) {
  const tile = map.tiles[startCell];
  if (!tile) return null;
  if (tile.baseType === 'exit') return { path: [startCell], exitId: tile.exitId, cost: 0 };
  if (field.next[startCell] === -1 || !Number.isFinite(field.dist[startCell])) return null;
  const path = [startCell];
  let cur = startCell;
  let guard = 0;
  while (guard++ < map.tiles.length * 2) {
    const nxt = field.next[cur];
    if (nxt === -1 || nxt === cur) break;
    path.push(nxt);
    cur = nxt;
    if (map.tiles[cur].baseType === 'exit') break;
  }
  const exitId = map.tiles[cur].baseType === 'exit' ? map.tiles[cur].exitId : field.goal[startCell];
  return { path, exitId, cost: field.dist[startCell] };
}

export function computeRoutes(map, terrain) {
  const field = computeExitField(map, terrain);
  const routes = {};
  for (const ent of map.entrances) {
    const start = ent.idx;
    if (!isWalkableCell(map, start, terrain) || field.next[start] === -1) {
      routes[ent.entranceId] = {
        entranceId: ent.entranceId,
        exitId: null,
        path: [],
        cost: Infinity,
        reachable: false,
      };
    } else {
      const r = reconstructPath(map, field, start);
      routes[ent.entranceId] = {
        entranceId: ent.entranceId,
        exitId: r ? r.exitId : null,
        path: r ? r.path : [],
        cost: r ? r.cost : Infinity,
        reachable: !!r,
      };
    }
  }
  return { field, routes };
}

export function pathsDiffer(a, b) {
  if (!a || !b) return true;
  if (a.exitId !== b.exitId) return true;
  if (a.path.length !== b.path.length) return true;
  for (let i = 0; i < a.path.length; i++) if (a.path[i] !== b.path[i]) return true;
  return false;
}

/**
 * 检查一项会改变阻挡/通行的操作是否合法，并给出新路线。
 * change: { nodesClosed?, uncloseNodes?, blockCells?, unblockCells?, tempOld? }
 * groundOccupied: [{id, cell, nextCell}]
 */
export function evaluateTerrainChange(map, currentTerrain, currentRoutes, change, groundOccupied = []) {
  const terrain = cloneTerrain(currentTerrain);
  if (change.nodesClosed) for (const c of change.nodesClosed) terrain.nodesClosed.add(c);
  if (change.uncloseNodes) for (const c of change.uncloseNodes) terrain.nodesClosed.delete(c);
  if (change.blockCells) {
    for (const c of change.blockCells) terrain.extraBlocked.add(typeof c === 'number' ? c : c.cell);
  }
  if (change.unblockCells) for (const c of change.unblockCells) terrain.extraBlocked.delete(c);
  if (change.tempOld) for (const c of change.tempOld) terrain.tempOld.add(c);

  const newlyBlocked = new Set();
  if (change.nodesClosed) for (const c of change.nodesClosed) newlyBlocked.add(c);
  if (change.blockCells) {
    for (const c of change.blockCells) newlyBlocked.add(typeof c === 'number' ? c : c.cell);
  }

  for (const occ of groundOccupied) {
    for (const bc of newlyBlocked) {
      if (occ.cell === bc || occ.nextCell === bc) {
        const tile = map.tiles[bc];
        return {
          ok: false,
          reason: `无法执行：${tile?.name || '目标位置'} 正被敌人占用`,
          blockedCell: bc,
          blockedEntrance: null,
          terrain,
          field: null,
          routes: null,
          changed: [],
        };
      }
    }
  }

  for (const bc of newlyBlocked) {
    if (!isWalkableCell(map, bc, currentTerrain)) {
      const tile = map.tiles[bc];
      return {
        ok: false,
        reason: `无法执行：${tile?.name || '目标位置'} 已不可通行`,
        blockedCell: bc,
        blockedEntrance: null,
        terrain,
        field: null,
        routes: null,
        changed: [],
      };
    }
  }

  const { field, routes } = computeRoutes(map, terrain);

  for (const ent of map.entrances) {
    if (!routes[ent.entranceId].reachable) {
      return {
        ok: false,
        reason: `无法执行：将封死入口 ${ent.entranceId}「${ent.name}」`,
        blockedCell: ent.idx,
        blockedEntrance: ent.entranceId,
        terrain,
        field: null,
        routes: null,
        changed: [],
      };
    }
  }

  for (const occ of groundOccupied) {
    let cell = occ.cell;
    if (!isWalkableCell(map, cell, terrain)) {
      const alt = neighborsOf(map, cell).find((nb) => isWalkableCell(map, nb, terrain));
      if (alt == null) {
        return {
          ok: false,
          reason: '无法执行：将困住场上的地面敌人',
          blockedCell: cell,
          blockedEntrance: null,
          terrain,
          field: null,
          routes: null,
          changed: [],
        };
      }
      cell = alt;
    }
    if (!Number.isFinite(field.dist[cell])) {
      return {
        ok: false,
        reason: '无法执行：将让场上的地面敌人无路可走',
        blockedCell: cell,
        blockedEntrance: null,
        terrain,
        field: null,
        routes: null,
        changed: [],
      };
    }
  }

  const changed = [];
  for (const ent of map.entrances) {
    const id = ent.entranceId;
    if (pathsDiffer(currentRoutes?.[id], routes[id])) changed.push(id);
  }
  return {
    ok: true,
    reason: '',
    blockedCell: null,
    blockedEntrance: null,
    terrain,
    field,
    routes,
    changed,
  };
}

export function routeFor(map, terrain, entranceId) {
  const { routes } = computeRoutes(map, terrain);
  return routes[entranceId];
}

export function terrainWithNodeIsolated(map, nodeIdOrCell, extra = {}) {
  let cell;
  if (typeof nodeIdOrCell === 'number' && nodeIdOrCell >= map.cols) {
    cell = nodeIdOrCell;
  } else {
    const n = map.nodeByNum.get(Number(nodeIdOrCell));
    cell = n ? n.idx : null;
  }
  if (cell == null) throw new Error(`未找到节点: ${nodeIdOrCell}`);
  const terrain = baseTerrain(map);
  terrain.nodesClosed.add(cell);
  for (const c of extra.tempOld || []) terrain.tempOld.add(c);
  for (const c of extra.blockCells || []) terrain.extraBlocked.add(c);
  return terrain;
}