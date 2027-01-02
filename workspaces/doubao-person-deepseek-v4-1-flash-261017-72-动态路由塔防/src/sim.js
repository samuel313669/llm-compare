// 《网络安全攻防战》战斗模拟（与渲染/DOM 完全解耦，可确定性步进）
import { TILE, OLD_SPEED_FACTOR, NODE_RECLAIM_CD } from './data.js';
import {
  parseMap,
  baseTerrain,
  computeRoutes,
  reconstructPath,
  computeExitField,
  evaluateTerrainChange,
  isWalkableCell,
  isEffectiveOld,
  neighborsOf,
} from './core.js';
import {
  TOWER_DEFS,
  ENEMY_DEFS,
  ITEM_DEFS,
  WAVES,
  START_RESOURCES,
  PASSIVE_COMPUTE_RATE,
  WAVE_CLEAR_BONUS,
  INTERMISSION_SECONDS,
  BRANCH_INTEL_COST,
  REFUND_RATE,
} from './content.js';

const EPS = 1e-9;

export function getTowerStats(type, level, branch = null) {
  const def = TOWER_DEFS[type];
  if (!def) return null;
  const levelStats = def.levels[level];
  const s = { ...levelStats };
  if (def.skill) s.skill = { ...def.skill, ...(levelStats.skill || {}) };
  if (level >= 2 && branch) {
    const b = (def.branches || []).find((x) => x.id === branch);
    if (b) {
      const st = b.stats;
      for (const k of Object.keys(st)) {
        if (k !== 'skill') s[k] = st[k];
      }
      if (st.skill) s.skill = { ...(s.skill || def.skill || {}), ...st.skill };
    }
  }
  if (def.skill && !s.skill) s.skill = { ...def.skill };
  return s;
}

export function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

export class Game {
  constructor(mapId, opts = {}) {
    this.opts = { ...opts };
    this.mapDef = parseMap(mapId).def;
    this.map = parseMap(mapId);
    this.cols = this.map.cols;
    this.rows = this.map.rows;
    this.mapId = this.map.id;
    this.nextId = 1;
    this.rngState = (opts.seed ?? 20261221) >>> 0;
    this._pendingEvents = [];
    this._pendingSpawnQueue = [];

    const terrain = baseTerrain();
    const { field, routes } = computeRoutes(this.map, terrain);
    const start = START_RESOURCES[this.mapId] || { compute: 300, intel: 70 };
    const nodeStates = new Map();
    for (const node of this.map.nodes) {
      nodeStates.set(node.idx, {
        cell: node.idx,
        nodeId: node.nodeId,
        name: node.name,
        isoType: null,
        isoId: null,
        hp: 0,
        maxHp: 0,
        cooldown: 0,
        cooldownTotal: NODE_RECLAIM_CD,
        expiresAt: null,
      });
    }
    const waves = WAVES[this.mapId] || [];
    this.state = {
      mapId: this.mapId,
      map: this.map,
      mapDef: this.mapDef,
      terrain,
      field,
      routes,
      routeVersion: 0,
      resources: { compute: start.compute, intel: start.intel },
      integrity: 100,
      maxIntegrity: 100,
      time: 0,
      phase: 'playing',
      waveState: 'ready', // ready | intermission | wave | won | lost
      waveIndex: -1,
      nextWave: 0,
      totalWaves: waves.length,
      waveTime: 0,
      intermission: 0,
      waveDef: null,
      spawnPlan: [],
      spawnCursor: 0,
      enemies: [],
      towers: [],
      towerById: new Map(),
      nodeStates,
      tempOlds: [],
      bossActions: [],
      itemReadyAt: { isolator: 0, downgrade: 0, restore: 0 },
      events: this._pendingEvents,
      fx: [],
      stats: {
        kills: 0,
        killsByType: {},
        leaks: 0,
        leakedDamage: 0,
        wavesCleared: 0,
        totalWaves: waves.length,
        computeEarned: 0,
        intelEarned: 0,
        towersBuilt: 0,
        towersLost: 0,
        payloadHits: 0,
        routeChanges: 0,
        skillsUsed: 0,
        itemsUsed: 0,
        isolations: 0,
        bossesKilled: 0,
      },
    };
  }

  // ------------------------------------------------------------------ 工具
  get stateRef() {
    return this.state;
  }

  _rand() {
    // 确定性 LCG，仅用于微小视觉偏移，不参与核心判定
    this.rngState = (Math.imul(this.rngState, 1664525) + 1013904223) >>> 0;
    return this.rngState / 4294967296;
  }

  _id() {
    return this.nextId++;
  }

  xy(cell) {
    return { x: cell % this.cols, y: Math.floor(cell / this.cols) };
  }

  cellAtPos(pos) {
    return clamp(Math.round(pos.y), 0, this.rows - 1) * this.cols + clamp(Math.round(pos.x), 0, this.cols - 1);
  }

  _dist(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  _emit(type, payload = {}) {
    const ev = { type, time: this.state.time, ...payload };
    this._pendingEvents.push(ev);
    return ev;
  }

  _fx(type, data) {
    const f = { type, id: this._id(), born: this.state.time, ...data };
    this.state.fx.push(f);
    return f;
  }

  drainEvents() {
    const out = this._pendingEvents.slice();
    this._pendingEvents.length = 0;
    return out;
  }

  towerAtCell(cell) {
    return this.state.towers.find((t) => !t.removed && t.cell === cell) || null;
  }

  towerById(id) {
    return this.state.towerById.get(id) || null;
  }

  nodeStateAt(cell) {
    return this.state.nodeStates.get(cell) || null;
  }

  isNodeCell(cell) {
    const tile = this.map.tiles[cell];
    return !!tile && tile.baseType === 'node';
  }

  // ------------------------------------------------------------------ 生成敌人
  spawnEnemy(type, entranceId, opts = {}) {
    const def = ENEMY_DEFS[type];
    if (!def) throw new Error(`未知敌人类型: ${type}`);
    const state = this.state;
    const map = this.map;
    const entrance = map.entranceById.get(entranceId);
    if (!entrance) return null;
    const isFlying = !!def.flags.flying;
    const id = this._id();
    const base = {
      id,
      type,
      def,
      state: 'moving',
      entranceId,
      isBoss: !!def.flags.boss,
      hp: opts.hp ?? def.hp,
      maxHp: opts.hp ?? def.hp,
      shield: 0,
      maxShield: 0,
      attackCooldown: opts.attackCooldown ?? 0.25,
      slowUntil: 0,
      slowFactor: 1,
      trappedUntil: 0,
      trapVulnUntil: 0,
      tauntingId: null,
      blockTowerId: null,
      siegeNodeCell: null,
      siegeCell: null,
      offPath: false,
      dead: false,
      leaked: false,
      revealed: !!opts.revealed,
      revealUntil: 0,
      copied: !!opts.copied,
      canCopy: opts.canCopy ?? true,
      speedMult: opts.speedMult ?? 1,
      armor: 0,
      phase: 0,
      spawnEntrance: entranceId,
      lastHitAt: -1,
      remainingToExit: 0,
      pos: { x: entrance.x, y: entrance.y },
      cell: null,
      nextCell: null,
      path: [],
      seg: 0,
      exitId: null,
    };
    if (isFlying) {
      // 伪热点：从入口直线飞向最近出口
      const ex = entrance;
      let best = null;
      for (const exit of map.exits) {
        const dz = Math.hypot(exit.x - ex.x, exit.y - ex.y);
        if (!best || dz < best.d - EPS) best = { d: dz, exit };
      }
      base.flyGoal = { x: best.exit.x, y: best.exit.y, exitId: best.exit.exitId };
      base.exitId = best.exit.exitId;
      base.pos = { x: ex.x, y: ex.y };
      base.remainingToExit = best.d;
      state.enemies.push(base);
      this._emit('spawn', { enemyId: base.id, enemyType: type, entranceId, flying: true, boss: base.isBoss });
      return base;
    }

    const route = state.routes[entranceId];
    if (!route || !route.reachable || !route.path || !route.path.length) {
      this._emit('spawnBlocked', { enemyType: type, entranceId });
      return null;
    }
    const path = route.path.slice();
    const start = this.xy(path[0]);
    base.path = path;
    base.seg = 0;
    base.cell = path[0];
    base.nextCell = path[1] ?? path[0];
    base.exitId = route.exitId;
    base.pos = { x: start.x, y: start.y };
    base.remainingToExit = path.length - 1;
    if (opts.pos) {
      base.pos = { x: opts.pos.x, y: opts.pos.y };
    } else {
      const jx = (this._rand() - 0.5) * 0.22;
      const jy = (this._rand() - 0.5) * 0.22;
      base.pos = { x: start.x + jx, y: start.y + jy };
    }
    if (base.isBoss) {
      base.skillCooldown = opts.skillCooldown ?? 4.5;
      base.spawnCooldown = 3.0;
      base.bossPhaseTriggered = [false, false];
      this._emit('bossSpawn', { enemyId: base.id, bossType: type, entranceId });
    }
    state.enemies.push(base);
    this._emit('spawn', { enemyId: base.id, enemyType: type, entranceId, boss: base.isBoss });
    return base;
  }

  // ------------------------------------------------------------------ 路线/地形重算
  _setRoutesFromEval(res, reason = 'terrain') {
    const state = this.state;
    state.terrain = res.terrain;
    state.routes = res.routes;
    state.field = res.field || computeRoutes(this.map, state.terrain).field;
    state.routeVersion++;
    state.stats.routeChanges++;
    this._rerouteAllGround();
    this._emit('terrainChanged', { reason, version: state.routeVersion, changed: res.changed || [] });
  }

  _recomputeTerrain(reason = 'terrain') {
    const state = this.state;
    const { field, routes } = computeRoutes(this.map, state.terrain);
    state.field = field;
    state.routes = routes;
    state.routeVersion++;
    this._rerouteAllGround();
    this._emit('terrainChanged', { reason, version: state.routeVersion });
  }

  _groundOccupied(excludeId = null) {
    const out = [];
    for (const e of this.state.enemies) {
      if (e.dead || e.leaked || !e.def.flags.ground) continue;
      if (excludeId != null && e.id === excludeId) continue;
      const cell = e.cell;
      let nextCell = e.nextCell ?? e.cell;
      if (cell == null) continue;
      out.push({ id: e.id, cell, nextCell });
    }
    return out;
  }

  _findWalkableStart(cell, field) {
    const map = this.map;
    const terrain = this.state.terrain;
    if (cell != null && isWalkableCell(map, cell, terrain) && Number.isFinite(field.dist[cell])) return cell;
    if (cell == null) return -1;
    // 先看邻格，再全图找最近可达格
    const nbs = neighborsOf(map, cell)
      .filter((nb) => isWalkableCell(map, nb, terrain) && Number.isFinite(field.dist[nb]))
      .sort((a, b) => a - b);
    if (nbs.length) return nbs[0];
    let best = -1;
    let bestD = Infinity;
    const c = this.xy(cell);
    for (const t of map.tiles) {
      if (!isWalkableCell(map, t.idx, terrain)) continue;
      if (!Number.isFinite(field.dist[t.idx])) continue;
      const d = Math.hypot(t.x - c.x, t.y - c.y);
      if (d < bestD) {
        bestD = d;
        best = t.idx;
      }
    }
    return best;
  }

  _nearestWalkableCell(pos, field) {
    const map = this.map;
    const terrain = this.state.terrain;
    let best = -1;
    let bestD = Infinity;
    for (const t of map.tiles) {
      if (!isWalkableCell(map, t.idx, terrain)) continue;
      if (!Number.isFinite(field.dist[t.idx])) continue;
      const d = Math.hypot(t.x - pos.x, t.y - pos.y);
      if (d < bestD) {
        bestD = d;
        best = t.idx;
      }
    }
    return best;
  }

  _rerouteEnemy(e, field = this.state.field) {
    if (e.dead || e.leaked || !e.def.flags.ground) return;
    const map = this.map;
    const ns = e.siegeNodeCell != null ? this.state.nodeStates.get(e.siegeNodeCell) : null;
    if (e.state === 'siege' || e.state === 'siege-attack') {
      if (ns && ns.isoType) {
        if (e.path && e.path.length) {
          e.cell = e.path[e.seg] ?? e.path[0];
          e.nextCell = e.path[e.seg + 1] ?? e.cell;
        }
        // 如果黑障封住了围攻击位或后续路径，则重新寻路
        if (e.state === 'siege-attack' && isWalkableCell(map, e.cell, this.state.terrain)) return;
      } else {
        this._clearSiege(e);
      }
    }
    if (e.blockTowerId != null) {
      e.blockTowerId = null;
      if (e.state === 'blocked') e.state = 'moving';
    }
    e.offPath = false;
    e.tauntingId = null;
    if (e.state === 'siege' || e.state === 'siege-attack') return;
    const start = this._findWalkableStart(e.cell, field);
    if (start < 0) {
      e.path = [];
      return;
    }
    const r = reconstructPath(map, field, start);
    if (!r) {
      e.path = [];
      return;
    }
    e.path = r.path;
    e.seg = 0;
    e.cell = r.path[0];
    e.nextCell = r.path[1] ?? r.path[0];
    e.exitId = r.exitId;
    e.remainingToExit = this._calcRemaining(e);
  }

  _rerouteAllGround() {
    const field = this.state.field;
    for (const e of this.state.enemies) {
      if (!e.dead && !e.leaked && e.def.flags.ground) this._rerouteEnemy(e, field);
    }
  }

  _clearSiege(e) {
    e.state = 'moving';
    e.siegeNodeCell = null;
    e.siegeCell = null;
  }

  _calcRemaining(e) {
    if (e.def.flags.flying) {
      return e.flyGoal ? Math.hypot(e.flyGoal.x - e.pos.x, e.flyGoal.y - e.pos.y) : 0;
    }
    if (!e.path || !e.path.length) return 0;
    const seg = clamp(e.seg, 0, e.path.length - 1);
    let rem = e.path.length - 1 - seg;
    if (seg + 1 < e.path.length) {
      const c = this.xy(e.path[seg + 1]);
      rem = Math.max(0, rem - 1) + Math.hypot(c.x - e.pos.x, c.y - e.pos.y);
    }
    return rem;
  }

  // ------------------------------------------------------------------ 塔：预览/放置/升级/撤下/技能
  getPlacementCost(type, cell) {
    const def = TOWER_DEFS[type];
    if (!def) return { compute: 0, intel: 0 };
    const cost = { compute: def.cost.compute || 0, intel: def.cost.intel || 0 };
    const tile = this.map.tiles[cell];
    if (type === 'firewall' && tile && tile.baseType === 'node') cost.intel += def.nodeIntelCost || 0;
    return cost;
  }

  _affordable(cost) {
    return this.state.resources.compute + EPS >= (cost.compute || 0) && this.state.resources.intel + EPS >= (cost.intel || 0);
  }

  _pendingLockIncludes(cell, excludeId = null) {
    for (const a of this.state.bossActions) {
      if (a.id === excludeId) continue;
      if (!a.applied && a.tiles && a.tiles.includes(cell)) return true;
    }
    return false;
  }

  _occupiedByEnemy(cell) {
    for (const e of this.state.enemies) {
      if (e.dead || e.leaked || !e.def.flags.ground) continue;
      if (e.cell === cell || e.nextCell === cell) return true;
    }
    return false;
  }

  previewPlaceTower(type, cell, angle = 0) {
    const def = TOWER_DEFS[type];
    if (!def) return { ok: false, reason: '未知塔类型' };
    const map = this.map;
    const tile = map.tiles[cell];
    const state = this.state;
    if (state.phase !== 'playing') return { ok: false, reason: '对局已结束' };
    if (!tile) return { ok: false, reason: '位置超出战场' };
    const bt = tile.baseType;
    const allowed = def.placement.some((p) => (p === 'link' ? bt === 'link' || bt === 'old' : bt === p));
    if (!allowed) {
      return { ok: false, reason: `无法部署：${def.name}只能部署在${def.placementLabel}`, cell };
    }
    if (this.towerAtCell(cell)) return { ok: false, reason: '无法部署：该格已有塔', cell };
    if (this._pendingLockIncludes(cell)) return { ok: false, reason: '无法部署：该格即将被封锁', cell };
    if (this._occupiedByEnemy(cell)) return { ok: false, reason: '无法部署：敌人正占据该格', cell };

    const ns = bt === 'node' ? state.nodeStates.get(cell) : null;
    if (bt === 'node') {
      if (ns.isoType) return { ok: false, reason: '无法部署：节点已被隔离', cell };
      if (ns.cooldown > EPS) return { ok: false, reason: `无法部署：节点再隔离冷却中（${Math.ceil(ns.cooldown)} 秒）`, cell };
    }
    const cost = this.getPlacementCost(type, cell);
    if (!this._affordable(cost)) {
      return {
        ok: false,
        reason: `资源不足：需要${cost.compute ? `${cost.compute} 算力` : ''}${cost.compute && cost.intel ? '、' : ''}${cost.intel ? `${cost.intel} 情报` : ''}`,
        cell,
        cost,
      };
    }
    // 链路/旧链路上的防火墙与蜜罐只阻挡敌人，不截断道路，因此不参与地形改道校验；
    // 只有部署在交换节点上时才会隔离节点并改变通行。
    let res = null;
    if (bt === 'node') {
      res = evaluateTerrainChange(map, state.terrain, state.routes, { nodesClosed: [cell] }, this._groundOccupied());
    }
    if (res && !res.ok) return { ok: false, reason: res.reason, cell, cost };
    const stats = getTowerStats(type, 1, null);
    return {
      ok: true,
      reason: '',
      cell,
      cost,
      stats,
      res,
      angle,
      range: this._previewRange(type, stats, cell),
    };
  }

  _previewRange(type, stats, cell) {
    if (type === 'interceptor' || type === 'sandbox') {
      return { shape: 'circle', radius: type === 'sandbox' ? stats.attackRadius : stats.range, detectRadius: stats.detectRadius, coneDeg: stats.coneDeg };
    }
    if (type === 'repair') return { shape: 'circle', radius: stats.range };
    if (type === 'honeypot') return { shape: 'circle', radius: stats.tauntRadius, skillRadius: stats.skill?.radius };
    if (type === 'firewall') return { shape: 'circle', radius: stats.range };
    return { shape: 'node', radius: 0 };
  }

  placeTower(type, cell, opts = {}) {
    const angle = opts.angle ?? 0;
    const pre = this.previewPlaceTower(type, cell, angle);
    if (!pre.ok) return { ok: false, reason: pre.reason };
    const state = this.state;
    const def = TOWER_DEFS[type];
    const stats = pre.stats;
    state.resources.compute -= pre.cost.compute;
    state.resources.intel -= pre.cost.intel;
    const tower = {
      id: this._id(),
      type,
      def,
      cell,
      level: 1,
      branch: null,
      stats,
      hp: stats.hp,
      maxHp: stats.hp,
      angle,
      cooldown: 0,
      skillCooldown: 0,
      encryptedUntil: 0,
      shieldHp: 0,
      shieldMax: 0,
      shieldUntil: 0,
      jammedUntil: 0,
      healing: false,
      healTargetId: null,
      computeInvested: pre.cost.compute,
      intelInvested: pre.cost.intel,
      removed: false,
      placedAt: state.time,
      targetingEnemyId: null,
    };
    state.towers.push(tower);
    state.towerById.set(tower.id, tower);
    state.stats.towersBuilt++;
    const tile = this.map.tiles[cell];
    const isolates = (type === 'gatekeeper' || (type === 'firewall' && tile.baseType === 'node'));
    if (isolates) {
      const ns = state.nodeStates.get(cell);
      ns.isoType = 'tower';
      ns.isoId = tower.id;
      ns.hp = tower.hp;
      ns.maxHp = tower.maxHp;
      ns.expiresAt = null;
      ns.cooldown = 0;
      state.stats.isolations++;
      this._setRoutesFromEval(pre.res, 'placeTower');
    }
    this._emit('towerPlaced', { towerId: tower.id, towerType: type, cell, angle, cost: pre.cost });
    return { ok: true, tower, changed: pre.res?.changed || [], res: pre.res };
  }

  previewUpgrade(towerId, branchId = null) {
    const tower = this.towerById(towerId);
    if (!tower || tower.removed) return { ok: false, reason: '未找到该塔' };
    if (tower.level >= 2) return { ok: false, reason: '已升至最高等级' };
    const def = tower.def;
    const hasBranches = !!(def.branches && def.branches.length);
    if (hasBranches) {
      if (!branchId) return { ok: false, reason: '请选择升级分支', requiresBranch: true, branches: def.branches };
      if (!def.branches.some((b) => b.id === branchId)) return { ok: false, reason: '未知的升级分支' };
    }
    const cost = { compute: def.upgradeCost, intel: hasBranches ? BRANCH_INTEL_COST : 0 };
    if (!this._affordable(cost)) {
      return { ok: false, reason: `资源不足：需要 ${cost.compute} 算力${cost.intel ? `、${cost.intel} 情报` : ''}`, cost };
    }
    const stats = getTowerStats(tower.type, 2, hasBranches ? branchId : null);
    return { ok: true, reason: '', cost, stats, tower, branchId: hasBranches ? branchId : null };
  }

  upgradeTower(towerId, branchId = null) {
    const pre = this.previewUpgrade(towerId, branchId);
    if (!pre.ok) return { ok: false, reason: pre.reason, requiresBranch: pre.requiresBranch };
    const state = this.state;
    const tower = pre.tower;
    state.resources.compute -= pre.cost.compute;
    state.resources.intel -= pre.cost.intel;
    const oldMax = tower.maxHp;
    tower.level = 2;
    tower.branch = pre.branchId;
    tower.stats = pre.stats;
    tower.maxHp = pre.stats.hp;
    tower.hp = Math.min(tower.maxHp, tower.hp + (tower.maxHp - oldMax));
    tower.computeInvested += pre.cost.compute;
    tower.intelInvested += pre.cost.intel;
    const ns = state.nodeStates.get(tower.cell);
    if (ns && ns.isoType === 'tower' && ns.isoId === tower.id) {
      ns.hp = tower.hp;
      ns.maxHp = tower.maxHp;
    }
    this._emit('towerUpgraded', { towerId: tower.id, towerType: tower.type, branch: tower.branch, level: 2, cost: pre.cost });
    return { ok: true, tower, branch: tower.branch };
  }

  previewSellTower(towerId) {
    const tower = this.towerById(towerId);
    if (!tower || tower.removed) return { ok: false, reason: '未找到该塔' };
    const refund = Math.floor(tower.computeInvested * REFUND_RATE);
    return { ok: true, refund };
  }

  sellTower(towerId) {
    const tower = this.towerById(towerId);
    if (!tower || tower.removed) return { ok: false, reason: '未找到该塔' };
    const refund = Math.floor(tower.computeInvested * REFUND_RATE);
    this.state.resources.compute += refund;
    this._removeTower(tower, { sold: true, refund });
    return { ok: true, refund };
  }

  _removeTower(tower, opts = {}) {
    const state = this.state;
    if (tower.removed) return;
    tower.removed = true;
    tower.hp = 0;
    tower.healing = false;
    tower.healTargetId = null;
    const ns = state.nodeStates.get(tower.cell);
    let terrainChanged = false;
    if (ns && ns.isoType === 'tower' && ns.isoId === tower.id) {
      const cd = Math.max(0, NODE_RECLAIM_CD - (tower.stats.cooldownReduction || 0));
      ns.isoType = null;
      ns.isoId = null;
      ns.hp = 0;
      ns.maxHp = 0;
      ns.expiresAt = null;
      ns.cooldownTotal = NODE_RECLAIM_CD;
      ns.cooldown = cd;
      state.terrain.nodesClosed.delete(tower.cell);
      terrainChanged = true;
    }
    state.towers = state.towers.filter((t) => t.id !== tower.id);
    state.towerById.delete(tower.id);
    // 释放被阻挡的敌人
    for (const e of state.enemies) {
      if (e.blockTowerId === tower.id) {
        e.blockTowerId = null;
        if (e.state === 'blocked') e.state = 'moving';
      }
    }
    if (opts.destroyed && !opts.sold) {
      state.stats.towersLost++;
      this._emit('towerDestroyed', { towerId: tower.id, towerType: tower.type, cell: tower.cell });
    } else if (opts.sold) {
      this._emit('towerSold', { towerId: tower.id, towerType: tower.type, cell: tower.cell, refund: opts.refund || 0 });
    }
    if (terrainChanged) {
      this._recomputeTerrain('towerRemoved');
    } else {
      // 即使路线未变，也要让被释放的敌人基于当前 field 重新取路
      this._rerouteAllGround();
    }
  }

  activateSkill(towerId) {
    const state = this.state;
    const tower = this.towerById(towerId);
    if (!tower || tower.removed) return { ok: false, reason: '未找到该塔' };
    if (!tower.def.skill) return { ok: false, reason: '该塔没有主动技能' };
    if (state.time < tower.encryptedUntil - EPS) return { ok: false, reason: '被加密，无法释放技能' };
    if (tower.skillCooldown > EPS) return { ok: false, reason: `技能冷却中（${Math.ceil(tower.skillCooldown)} 秒）` };
    const skill = tower.stats.skill;
    const center = this.xy(tower.cell);
    if (tower.type === 'honeypot') {
      let affected = 0;
      for (const e of state.enemies) {
        if (e.dead || e.leaked || !e.def.flags.ground || e.def.flags.boss) continue;
        if (this._dist(e.pos, center) <= skill.radius + EPS) {
          e.trappedUntil = Math.max(e.trappedUntil, state.time + skill.duration);
          if (skill.vulnBonus) e.trapVulnUntil = Math.max(e.trapVulnUntil, state.time + skill.duration);
          affected++;
        }
      }
      tower.skillCooldown = skill.cooldown;
      state.stats.skillsUsed++;
      this._fx('trapRing', { x: center.x, y: center.y, radius: skill.radius, until: state.time + 0.55 });
      this._emit('skillUsed', { towerId, towerType: 'honeypot', skill: '诱捕', affected });
      return { ok: true, affected, radius: skill.radius };
    }
    if (tower.type === 'repair') {
      let affected = 0;
      let shielded = 0;
      const radius = tower.stats.range + (skill.radiusBonus ?? skill.skillRadiusBonus ?? 0);
      for (const t of state.towers) {
        if (t.removed || t.hp <= 0) continue;
        if (this._dist(this.xy(t.cell), center) > radius + EPS) continue;
        t.encryptedUntil = 0;
        affected++;
        if (state.time < t.jammedUntil - EPS) continue;
        const cur = state.time < t.shieldUntil - EPS ? t.shieldHp : 0;
        const shieldAmt = skill.shield ?? tower.stats.shield ?? 0;
        const shieldDur = skill.shieldDuration ?? tower.stats.shieldDuration ?? 8;
        t.shieldHp = Math.max(cur, shieldAmt);
        t.shieldMax = Math.max(t.shieldMax || 0, shieldAmt);
        t.shieldUntil = state.time + shieldDur;
        shielded++;
      }
      tower.skillCooldown = skill.cooldown;
      state.stats.skillsUsed++;
      this._fx('shieldRing', { x: center.x, y: center.y, radius, until: state.time + 0.6 });
      this._emit('skillUsed', { towerId, towerType: 'repair', skill: '冗余切换', affected, shielded });
      return { ok: true, affected, shielded, radius };
    }
    return { ok: false, reason: '该塔没有主动技能' };
  }

  // ------------------------------------------------------------------ 道具
  _resolveCell(target) {
    if (target == null) return -1;
    if (typeof target === 'number') return target;
    if (target.cell != null) return target.cell;
    if (target.nodeId != null) {
      const n = this.map.nodeByNum.get(Number(target.nodeId));
      return n ? n.idx : -1;
    }
    if (typeof target === 'object' && Number.isFinite(target.x) && Number.isFinite(target.y)) {
      const x = Math.round(target.x);
      const y = Math.round(target.y);
      if (x < 0 || y < 0 || x >= this.cols || y >= this.rows) return -1;
      return y * this.cols + x;
    }
    return -1;
  }

  getItemCooldown(itemId) {
    const ready = this.state.itemReadyAt[itemId] || 0;
    return Math.max(0, ready - this.state.time);
  }

  previewItem(itemId, target) {
    const def = ITEM_DEFS[itemId];
    const state = this.state;
    if (!def) return { ok: false, reason: '未知道具' };
    if (state.phase !== 'playing') return { ok: false, reason: '对局已结束' };
    const cd = this.getItemCooldown(itemId);
    if (cd > EPS) return { ok: false, reason: `冷却中（${Math.ceil(cd)} 秒）`, cooldown: cd };
    const cost = { compute: def.resource === 'compute' ? def.cost : 0, intel: def.resource === 'intel' ? def.cost : 0 };
    if (!this._affordable(cost)) {
      return { ok: false, reason: `资源不足：需要 ${def.cost} ${def.category}` };
    }
    if (itemId === 'isolator') {
      const cell = this._resolveCell(target);
      const ns = state.nodeStates.get(cell);
      const tile = this.map.tiles[cell];
      if (!ns || !tile || tile.baseType !== 'node') return { ok: false, reason: '只能投放于交换节点' };
      if (ns.isoType) return { ok: false, reason: '该节点已被隔离' };
      if (this.towerAtCell(cell)) return { ok: false, reason: '节点上已有塔' };
      if (ns.cooldown > EPS) return { ok: false, reason: `节点再隔离冷却中（${Math.ceil(ns.cooldown)} 秒）` };
      if (this._pendingLockIncludes(cell)) return { ok: false, reason: '该节点即将被封锁' };
      if (this._occupiedByEnemy(cell)) return { ok: false, reason: '节点正被敌人占用' };
      const res = evaluateTerrainChange(this.map, state.terrain, state.routes, { nodesClosed: [cell] }, this._groundOccupied());
      if (!res.ok) return { ok: false, reason: res.reason, cell };
      return { ok: true, reason: '', cell, cost, res, hp: def.hp, duration: def.duration, changed: res.changed };
    }
    if (itemId === 'downgrade') {
      const cell = this._resolveCell(target);
      const tile = this.map.tiles[cell];
      if (!tile) return { ok: false, reason: '目标位置超出战场' };
      if (!['link', 'old', 'node'].includes(tile.baseType)) return { ok: false, reason: '只能以可通行链路为中心投放' };
      const center = this.xy(cell);
      const affected = [];
      for (const t of this.map.tiles) {
        if (t.baseType !== 'link') continue;
        if (state.terrain.tempOld.has(t.idx)) continue;
        if (Math.hypot(t.x - center.x, t.y - center.y) <= def.radius + EPS) affected.push(t.idx);
      }
      if (!affected.length) return { ok: false, reason: '范围内没有可降级的普通链路', cell };
      const res = evaluateTerrainChange(this.map, state.terrain, state.routes, { tempOld: affected }, []);
      if (!res.ok) return { ok: false, reason: res.reason, cell };
      return {
        ok: true,
        reason: '',
        cell,
        center,
        radius: def.radius,
        cost,
        res,
        tiles: affected,
        duration: def.duration,
        changed: res.changed,
      };
    }
    if (itemId === 'restore') {
      const tid = typeof target === 'object' && target ? target.towerId ?? target.id ?? target : target;
      const tower = this.towerById(tid);
      if (!tower || tower.removed) return { ok: false, reason: '请选择一座存活的己方塔' };
      const encrypted = state.time < tower.encryptedUntil - EPS;
      const damaged = tower.hp < tower.maxHp - 1e-6;
      if (!encrypted && !damaged) return { ok: false, reason: '该塔未受损且未被加密' };
      const heal = Math.min(tower.maxHp - tower.hp, tower.maxHp * 0.45);
      return { ok: true, reason: '', cost, towerId: tower.id, heal, encrypted, cell: tower.cell };
    }
    return { ok: false, reason: '未知道具' };
  }

  useItem(itemId, target) {
    const def = ITEM_DEFS[itemId];
    const pre = this.previewItem(itemId, target);
    if (!pre.ok) return { ok: false, reason: pre.reason };
    const state = this.state;
    state.resources.compute -= pre.cost.compute;
    state.resources.intel -= pre.cost.intel;
    state.stats.itemsUsed++;
    state.itemReadyAt[itemId] = state.time + def.cooldown;
    if (itemId === 'isolator') {
      const ns = state.nodeStates.get(pre.cell);
      const id = this._id();
      ns.isoType = 'isolator';
      ns.isoId = id;
      ns.hp = def.hp;
      ns.maxHp = def.hp;
      ns.expiresAt = state.time + def.duration;
      ns.cooldown = 0;
      state.stats.isolations++;
      this._setRoutesFromEval(pre.res, 'isolator');
      this._fx('isolatorDrop', { x: pre.cell % this.cols, y: Math.floor(pre.cell / this.cols), until: state.time + 0.5 });
      this._emit('itemUsed', { itemId, cell: pre.cell, changed: pre.changed });
      return { ok: true, cell: pre.cell, changed: pre.changed, expiresAt: ns.expiresAt };
    }
    if (itemId === 'downgrade') {
      const entry = {
        id: this._id(),
        tiles: pre.tiles.slice(),
        center: pre.center,
        expiresAt: state.time + def.duration,
        createdAt: state.time,
      };
      state.tempOlds.push(entry);
      state.terrain.tempOld = new Set([...state.terrain.tempOld, ...pre.tiles]);
      this._setRoutesFromEval(pre.res, 'downgrade');
      this._fx('downgradeWave', {
        x: pre.center.x,
        y: pre.center.y,
        radius: def.radius,
        until: state.time + def.duration,
        born: state.time,
      });
      this._emit('itemUsed', { itemId, center: pre.center, tiles: pre.tiles.slice(), radius: def.radius, changed: pre.changed });
      return { ok: true, center: pre.center, tiles: pre.tiles.slice(), changed: pre.changed, expiresAt: entry.expiresAt };
    }
    if (itemId === 'restore') {
      const tower = this.towerById(pre.towerId);
      if (!tower || tower.removed) return { ok: false, reason: '目标已不存在' };
      const before = tower.hp;
      tower.hp = Math.min(tower.maxHp, tower.hp + tower.maxHp * 0.45);
      tower.encryptedUntil = 0;
      const ns = state.nodeStates.get(tower.cell);
      if (ns && ns.isoType === 'tower' && ns.isoId === tower.id) ns.hp = tower.hp;
      this._fx('restoreSpark', { x: tower.cell % this.cols, y: Math.floor(tower.cell / this.cols), until: state.time + 0.6 });
      this._emit('itemUsed', { itemId, towerId: tower.id, cell: tower.cell, healed: tower.hp - before });
      return { ok: true, towerId: tower.id, healed: tower.hp - before, cell: tower.cell };
    }
    return { ok: false, reason: '未知道具' };
  }

  // ------------------------------------------------------------------ 波次
  startNextWave() {
    const state = this.state;
    if (state.phase !== 'playing') return false;
    if (state.waveState !== 'ready' && state.waveState !== 'intermission') return false;
    const waves = WAVES[this.mapId];
    if (state.nextWave >= waves.length) return false;
    const idx = state.nextWave;
    const def = waves[idx];
    state.waveIndex = idx;
    state.nextWave = idx + 1;
    state.waveDef = def;
    state.waveTime = 0;
    state.waveState = 'wave';
    state.spawnCursor = 0;
    const plan = [];
    let seq = 0;
    for (const gr of def.groups) {
      for (let i = 0; i < gr.count; i++) {
        plan.push({
          t: gr.delay + i * gr.interval,
          entrance: gr.entrance,
          type: gr.type,
          groupSeq: seq++,
        });
      }
    }
    plan.sort((a, b) => (Math.abs(a.t - b.t) > EPS ? a.t - b.t : a.groupSeq - b.groupSeq));
    state.spawnPlan = plan;
    state.intermission = 0;
    this._emit('waveStart', { waveIndex: idx, waveNumber: idx + 1, total: waves.length, boss: def.boss || null, floodPeak: !!def.floodPeak });
    return true;
  }

  /** 可跳过休整秒数 */
  skipIntermission() {
    return this.startNextWave();
  }

  _updateWave(dt) {
    const state = this.state;
    if (state.waveState === 'intermission') {
      state.intermission -= dt;
      if (state.intermission <= 0) {
        state.intermission = 0;
        this.startNextWave();
      }
    }
    if (state.waveState === 'wave') {
      state.waveTime += dt;
      const plan = state.spawnPlan;
      while (state.spawnCursor < plan.length && plan[state.spawnCursor].t <= state.waveTime + EPS) {
        const sp = plan[state.spawnCursor++];
        this.spawnEnemy(sp.type, sp.entrance);
      }
    }
  }

  _completeWave() {
    const state = this.state;
    state.stats.wavesCleared++;
    const bonus = WAVE_CLEAR_BONUS;
    state.resources.compute += bonus.compute;
    state.resources.intel += bonus.intel;
    state.stats.computeEarned += bonus.compute;
    state.stats.intelEarned += bonus.intel;
    this._emit('waveCleared', { waveIndex: state.waveIndex, bonus });
    const waves = WAVES[this.mapId];
    if (state.nextWave >= waves.length) {
      state.waveState = 'won';
      state.phase = 'won';
      this._emit('gameOver', { result: 'win', integrity: state.integrity });
    } else {
      state.waveState = 'intermission';
      state.intermission = this.opts.intermission ?? INTERMISSION_SECONDS;
      this._emit('intermissionStart', { seconds: state.intermission, nextWave: state.nextWave });
    }
  }

  _lose() {
    const state = this.state;
    if (state.phase !== 'playing') return;
    state.phase = 'lost';
    state.waveState = 'lost';
    this._emit('gameOver', { result: 'lose', integrity: state.integrity });
  }

  // ------------------------------------------------------------------ 定时事件：旧协议/隔离器/Boss 技能
  _rebuildLockedTiles() {
    const state = this.state;
    const blocked = new Set();
    for (const a of state.bossActions) {
      if (a.applied && a.tiles) for (const c of a.tiles) blocked.add(c);
    }
    state.terrain.extraBlocked = blocked;
  }

  _updateTimedEvents(dt) {
    const state = this.state;
    let terrainDirty = false;

    // 节点再隔离冷却
    for (const ns of state.nodeStates.values()) {
      if (!ns.isoType && ns.cooldown > 0) {
        ns.cooldown = Math.max(0, ns.cooldown - dt);
      }
    }

    // 隔离器到期
    for (const ns of [...state.nodeStates.values()]) {
      if (ns.isoType === 'isolator' && ns.expiresAt != null && state.time >= ns.expiresAt - EPS) {
        this._endIsolation(ns.cell, 'expired');
        terrainDirty = true;
      }
    }

    // 协议降级到期
    if (state.tempOlds.length) {
      const expired = state.tempOlds.filter((e) => state.time >= e.expiresAt - EPS);
      if (expired.length) {
        state.tempOlds = state.tempOlds.filter((e) => state.time < e.expiresAt - EPS);
        const set = new Set();
        for (const e of state.tempOlds) for (const c of e.tiles) set.add(c);
        state.terrain.tempOld = set;
        terrainDirty = true;
        this._emit('tempOldExpired', { count: expired.length });
      }
    }

    // Boss 行动（预警 -> 生效 -> 结束）
    if (state.bossActions.length) {
      const remove = [];
      for (const a of state.bossActions) {
        if (!a.applied && state.time >= a.applyAt - EPS) {
          if (a.kind === 'surge') {
            this._applySurge(a);
            remove.push(a);
            if (a.removedIsolator) terrainDirty = true;
          } else if (a.kind === 'blackhole' || a.kind === 'lock') {
            // 生效前若目标格被其他操作占用则取消
            const invalid = a.tiles.some((c) => !isWalkableCell(this.map, c, state.terrain) || this._pendingLockIncludes(c, a.id));
            if (invalid) {
              this._emit('bossActionCancelled', { k: a.kind, id: a.id });
              remove.push(a);
            } else {
              a.applied = true;
              a.appliedAt = state.time;
              a.expiresAt = state.time + a.duration;
              this._rebuildLockedTiles();
              terrainDirty = true;
              this._emit(a.kind === 'lock' ? 'ringLocked' : 'blackholeOpened', {
                tiles: a.tiles.slice(),
                bossType: a.bossType,
              });
              this._fx(a.kind === 'lock' ? 'lockOpen' : 'blackholeOpen', {
                tiles: a.tiles.slice(),
                until: state.time + 0.7,
                duration: a.duration,
              });
            }
          }
        } else if (a.applied && state.time >= a.expiresAt - EPS) {
          remove.push(a);
          terrainDirty = true;
          this._emit(a.kind === 'lock' ? 'ringUnlocked' : 'blackholeClosed', {
            tiles: a.tiles.slice(),
            bossType: a.bossType,
          });
        }
      }
      if (remove.length) {
        state.bossActions = state.bossActions.filter((a) => !remove.includes(a));
        if (remove.some((a) => a.kind !== 'surge')) {
          this._rebuildLockedTiles();
          terrainDirty = true;
        }
      }
    }

    if (terrainDirty) {
      this._recomputeTerrain('timedEvent');
    }
  }

  _endIsolation(cell, reason) {
    const state = this.state;
    const ns = state.nodeStates.get(cell);
    if (!ns || !ns.isoType) return;
    if (ns.isoType === 'isolator') {
      ns.isoType = null;
      ns.isoId = null;
      ns.hp = 0;
      ns.maxHp = 0;
      ns.expiresAt = null;
      ns.cooldown = NODE_RECLAIM_CD;
      ns.cooldownTotal = NODE_RECLAIM_CD;
      state.terrain.nodesClosed.delete(cell);
      this._emit('isolationEnded', { cell, reason, source: 'isolator' });
    }
  }

  _applySurge(a) {
    const state = this.state;
    const affected = [];
    a.removedIsolator = false;
    for (const cell of a.nodes) {
      const ns = state.nodeStates.get(cell);
      if (!ns || !ns.isoType) continue;
      if (ns.isoType === 'isolator') {
        affected.push({ cell, source: 'isolator' });
        this._fx('surgeHit', { x: cell % this.cols, y: Math.floor(cell / this.cols), until: state.time + 0.6 });
        ns.isoType = null;
        ns.isoId = null;
        ns.hp = 0;
        ns.maxHp = 0;
        ns.expiresAt = null;
        ns.cooldown = NODE_RECLAIM_CD;
        ns.cooldownTotal = NODE_RECLAIM_CD;
        state.terrain.nodesClosed.delete(cell);
        a.removedIsolator = true;
        this._emit('isolationEnded', { cell, reason: 'surge', source: 'isolator' });
      } else if (ns.isoType === 'tower') {
        const tower = this.towerById(ns.isoId);
        if (tower && !tower.removed) {
          affected.push({ cell, source: 'tower' });
          this._fx('surgeHit', { x: cell % this.cols, y: Math.floor(cell / this.cols), until: state.time + 0.6 });
          this._damageTower(tower, 140, { source: 'surge' });
        }
      }
    }
    this._emit('bossSurge', { nodes: a.nodes.slice(), affected, bossId: a.bossId });
    return a.removedIsolator;
  }

  // ------------------------------------------------------------------ 主步进
  step(dt = 1 / 60) {
    const state = this.state;
    if (!(dt > 0)) return;
    dt = Math.min(dt, 0.05);
    state.time += dt;
    if (state.phase !== 'playing') return;

    // 被动算力
    const passive = PASSIVE_COMPUTE_RATE * dt;
    state.resources.compute += passive;
    state.stats.computeEarned += passive;

    this._updateWave(dt);
    this._updateTimedEvents(dt);

    // 塔更新（先检测/攻击）
    for (const t of [...state.towers]) {
      if (t.removed) continue;
      this._updateTower(t, dt);
    }

    // 敌人更新
    for (const e of [...state.enemies]) {
      if (e.dead || e.leaked) continue;
      if (e.def.flags.flying) this._updateFlying(e, dt);
      else this._updateGroundEnemy(e, dt);
    }

    // 光环与 Boss 技能
    for (const e of [...state.enemies]) {
      if (e.dead || e.leaked) continue;
      if (e.def.flags.shieldAura) this._updatePackerAura(e, dt);
      if (e.def.flags.boss) this._updateBoss(e, dt);
    }

    this._cleanup();

    if (state.phase === 'playing' && state.waveState === 'wave') {
      if (state.spawnCursor >= state.spawnPlan.length && state.enemies.length === 0) {
        this._completeWave();
      }
    }
  }

  _cleanup() {
    const state = this.state;
    state.enemies = state.enemies.filter((e) => !e.dead && !e.leaked);
    state.towers = state.towers.filter((t) => !t.removed);
    state.fx = state.fx.filter((f) => f.until > state.time);
  }

  // ------------------------------------------------------------------ 塔逻辑
  _updateTower(t, dt) {
    const state = this.state;
    t.cooldown = Math.max(0, t.cooldown - dt);
    t.skillCooldown = Math.max(0, t.skillCooldown - dt);
    t.targetingEnemyId = null;
    // 护盾过期
    if (t.shieldUntil > 0 && state.time >= t.shieldUntil - EPS) {
      t.shieldHp = 0;
      t.shieldUntil = 0;
    }
    if (state.time < t.encryptedUntil - EPS) {
      t.healing = false;
      t.healTargetId = null;
      return;
    }
    const center = this.xy(t.cell);
    const stats = t.stats;
    const jamMul = state.time < t.jammedUntil - EPS ? 0.7 : 1;
    switch (t.type) {
      case 'firewall': {
        if (t.cooldown > 0) return;
        const range = stats.range;
        let target = null;
        let bestKey = Infinity;
        for (const e of state.enemies) {
          if (e.dead || e.leaked || !e.def.flags.ground) continue;
          if (this._dist(e.pos, center) > range + EPS) continue;
          if (this._isStealthed(e) && e.blockTowerId !== t.id) continue;
          const key = e.blockTowerId === t.id ? -1 : e.remainingToExit;
          if (key < bestKey - EPS || (Math.abs(key - bestKey) <= EPS && (!target || e.id < target.id))) {
            bestKey = key;
            target = e;
          }
        }
        if (!target) return;
        t.targetingEnemyId = target.id;
        const dmg = stats.damage * jamMul;
        this._damageEnemy(target, dmg, { source: 'firewall', sourceTowerId: t.id });
        t.cooldown = stats.interval;
        this._fx('bolt', {
          x: center.x,
          y: center.y,
          tx: target.pos.x,
          ty: target.pos.y,
          color: t.def.color,
          until: state.time + 0.16,
        });
        break;
      }
      case 'interceptor': {
        if (t.cooldown > 0) return;
        const halfCone = ((stats.coneDeg * Math.PI) / 180) / 2;
        const candidates = [];
        for (const e of state.enemies) {
          if (e.dead || e.leaked) continue;
          const dx = e.pos.x - center.x;
          const dy = e.pos.y - center.y;
          const d = Math.hypot(dx, dy);
          if (d > stats.range + EPS) continue;
          if (this._isStealthed(e)) continue;
          const aim = Math.atan2(dy, dx);
          if (Math.abs(angleDiff(aim, t.angle)) > halfCone + 1e-6) continue;
          candidates.push(e);
        }
        if (!candidates.length) return;
        candidates.sort((a, b) => (Math.abs(a.remainingToExit - b.remainingToExit) > 1e-6 ? a.remainingToExit - b.remainingToExit : a.id - b.id));
        const pierce = stats.pierce || 1;
        const hitList = candidates.slice(0, pierce);
        const dmg = stats.damage * jamMul;
        for (const target of hitList) {
          this._damageEnemy(target, dmg, { source: 'interceptor', sourceTowerId: t.id });
          if (stats.slowFactor && stats.slowDuration && !target.dead) {
            target.slowUntil = Math.max(target.slowUntil, state.time + stats.slowDuration);
            target.slowFactor = Math.min(target.slowFactor, stats.slowFactor);
          }
        }
        t.targetingEnemyId = hitList[0].id;
        t.cooldown = stats.interval;
        const len = stats.range;
        this._fx(stats.mode === 'pierce' ? 'pierceBeam' : 'shot', {
          x: center.x,
          y: center.y,
          tx: center.x + Math.cos(t.angle) * len,
          ty: center.y + Math.sin(t.angle) * len,
          targetX: hitList[0].pos.x,
          targetY: hitList[0].pos.y,
          hitIds: hitList.map((e) => e.id),
          color: t.def.color,
          until: state.time + (stats.mode === 'pierce' ? 0.2 : 0.12),
        });
        break;
      }
      case 'sandbox': {
        const detectR = stats.detectRadius;
        for (const e of state.enemies) {
          if (e.dead || e.leaked || !e.def.flags.ground) continue;
          if (this._dist(e.pos, center) <= detectR + EPS) {
            this._revealEnemy(e, 'sandbox');
          }
        }
        if (t.cooldown > 0) return;
        const hit = [];
        for (const e of state.enemies) {
          if (e.dead || e.leaked || !e.def.flags.ground) continue;
          if (this._dist(e.pos, center) <= stats.attackRadius + EPS) hit.push(e);
        }
        if (!hit.length) return;
        const dmg = stats.damage * jamMul;
        for (const e of hit) {
          this._damageEnemy(e, dmg, { source: 'sandbox', sourceTowerId: t.id, aoe: true });
        }
        t.cooldown = stats.interval;
        this._fx('pulse', {
          x: center.x,
          y: center.y,
          radius: stats.attackRadius,
          detectRadius: detectR,
          color: t.def.color,
          until: state.time + 0.42,
        });
        this._emit('sandboxPulse', { towerId: t.id, hits: hit.length });
        break;
      }
      case 'repair': {
        // 治疗范围内血量比例最低的其他友塔
        let target = null;
        let bestRatio = 0.9999;
        for (const o of state.towers) {
          if (o.removed || o.id === t.id || o.hp <= 0) continue;
          if (this._dist(this.xy(o.cell), center) > stats.range + EPS) continue;
          const ratio = o.hp / o.maxHp;
          if (ratio < bestRatio - 1e-6 || (Math.abs(ratio - bestRatio) <= 1e-6 && target && o.id < target.id)) {
            if (ratio < 0.9999) {
              bestRatio = ratio;
              target = o;
            }
          }
        }
        if (!target) {
          t.healing = false;
          t.healTargetId = null;
          return;
        }
        const heal = stats.healRate * dt * jamMul;
        target.hp = Math.min(target.maxHp, target.hp + heal);
        const ns = state.nodeStates.get(target.cell);
        if (ns && ns.isoType === 'tower' && ns.isoId === target.id) ns.hp = target.hp;
        t.healing = true;
        t.healTargetId = target.id;
        break;
      }
      default:
        break;
    }
  }

  _isStealthed(e) {
    if (e.def.id === 'trojan') return !e.revealed;
    if (e.def.id === 'zheYing' && e.phase === 0) return !(e.revealUntil > this.state.time + EPS);
    return false;
  }

  _revealEnemy(e, source) {
    const state = this.state;
    if (e.def.id === 'trojan') {
      if (!e.revealed) {
        e.revealed = true;
        this._emit('enemyDetected', { enemyId: e.id, enemyType: e.type, source });
        this._fx('detectPing', { x: e.pos.x, y: e.pos.y, until: state.time + 0.35 });
      }
    } else if (e.def.id === 'zheYing' && e.phase === 0) {
      const was = e.revealUntil > state.time + EPS;
      e.revealUntil = Math.max(e.revealUntil, state.time + 2.5);
      if (!was) this._emit('enemyDetected', { enemyId: e.id, enemyType: e.type, source });
    }
  }

  // ------------------------------------------------------------------ 伤害逻辑
  _damageEnemy(e, amount, opts = {}) {
    if (e.dead || e.leaked) return 0;
    const state = this.state;
    let dmg = amount;
    if (e.trapVulnUntil > state.time + EPS) dmg *= 1.3;
    if (e.armor > 0) dmg *= 1 - e.armor;
    dmg = Math.max(0, dmg);
    let toHp = dmg;
    if (e.shield > 0) {
      const absorbed = Math.min(e.shield, toHp);
      e.shield -= absorbed;
      toHp -= absorbed;
      if (e.shield <= 0) {
        e.shield = 0;
        this._emit('shieldBroken', { enemyId: e.id, enemyType: e.type });
        this._fx('shieldBreak', { x: e.pos.x, y: e.pos.y, until: state.time + 0.35 });
      }
    }
    if (toHp > 0) e.hp -= toHp;
    e.lastHitAt = state.time;
    if (e.hp <= 0) {
      e.hp = 0;
      this._killEnemy(e, opts);
    } else if (e.def.flags.boss) {
      this._checkBossPhase(e);
    }
    return dmg;
  }

  _damageTower(tower, amount, opts = {}) {
    if (!tower || tower.removed) return 0;
    const state = this.state;
    let dmg = amount;
    if (tower.shieldHp > 0 && tower.shieldUntil > state.time + EPS) {
      const absorbed = Math.min(tower.shieldHp, dmg);
      tower.shieldHp -= absorbed;
      dmg -= absorbed;
      if (tower.shieldHp <= 0) {
        tower.shieldHp = 0;
        this._emit('towerShieldBroken', { towerId: tower.id, towerType: tower.type });
      }
    }
    if (dmg > 0) tower.hp = Math.max(0, tower.hp - dmg);
    const ns = state.nodeStates.get(tower.cell);
    if (ns && ns.isoType === 'tower' && ns.isoId === tower.id) ns.hp = tower.hp;
    if (tower.hp <= 0) {
      this._removeTower(tower, { destroyed: true, source: opts.source || 'enemy' });
    }
    return dmg;
  }

  _killEnemy(e, opts = {}) {
    if (e.dead) return;
    const state = this.state;
    e.dead = true;
    e.hp = 0;
    state.stats.kills++;
    state.stats.killsByType[e.type] = (state.stats.killsByType[e.type] || 0) + 1;
    const reward = e.def.reward || { compute: 0, intel: 0 };
    state.resources.compute += reward.compute || 0;
    state.resources.intel += reward.intel || 0;
    state.stats.computeEarned += reward.compute || 0;
    state.stats.intelEarned += reward.intel || 0;
    if (e.def.flags.boss) state.stats.bossesKilled++;
    this._emit('enemyKilled', {
      enemyId: e.id,
      enemyType: e.type,
      boss: !!e.def.flags.boss,
      x: e.pos.x,
      y: e.pos.y,
      reward,
    });
    this._fx('burst', {
      x: e.pos.x,
      y: e.pos.y,
      color: e.def.color,
      size: e.def.size,
      until: state.time + 0.45,
    });
    // 未显形木马被范围攻击击杀 -> 释放载荷
    if (e.def.flags.payload && !e.revealed && opts.allowPayload !== false) {
      const payload = e.def.payload;
      state.stats.payloadHits++;
      this._fx('payload', {
        x: e.pos.x,
        y: e.pos.y,
        radius: payload.radius,
        until: state.time + 0.6,
      });
      this._emit('payloadTriggered', { enemyId: e.id, x: e.pos.x, y: e.pos.y, radius: payload.radius });
      for (const t of [...state.towers]) {
        if (t.removed) continue;
        if (this._dist(this.xy(t.cell), e.pos) <= payload.radius + EPS) {
          this._damageTower(t, payload.damage, { source: 'payload' });
        }
      }
    }
  }

  _leakEnemy(e) {
    if (e.leaked || e.dead) return;
    const state = this.state;
    e.leaked = true;
    const leak = e.def.leak || 0;
    state.integrity = Math.max(0, state.integrity - leak);
    state.stats.leaks++;
    state.stats.leakedDamage += leak;
    this._emit('enemyLeaked', {
      enemyId: e.id,
      enemyType: e.type,
      boss: !!e.def.flags.boss,
      leak,
      integrity: state.integrity,
      x: e.pos.x,
      y: e.pos.y,
    });
    if (state.integrity <= 0) this._lose();
  }

  // ------------------------------------------------------------------ 敌人：通用
  _enemySpeed(e) {
    const state = this.state;
    let sp = e.def.speed * (e.speedMult || 1);
    if (e.def.flags.ground) {
      const onOld =
        isEffectiveOld(this.map, e.cell, state.terrain) || (e.nextCell != null && isEffectiveOld(this.map, e.nextCell, state.terrain));
      if (onOld) sp *= OLD_SPEED_FACTOR;
    }
    if (e.slowUntil > state.time + EPS && e.slowFactor < 1) sp *= e.slowFactor;
    return sp;
  }

  _updateFlying(e, dt) {
    const state = this.state;
    if (e.trappedUntil > state.time + EPS) return;
    const goal = e.flyGoal;
    const dx = goal.x - e.pos.x;
    const dy = goal.y - e.pos.y;
    const d = Math.hypot(dx, dy);
    e.remainingToExit = d;
    if (d <= 1e-6) {
      this._leakEnemy(e);
      return;
    }
    const sp = this._enemySpeed(e);
    const stepLen = sp * dt;
    if (stepLen >= d) {
      e.pos.x = goal.x;
      e.pos.y = goal.y;
      e.remainingToExit = 0;
      this._leakEnemy(e);
    } else {
      e.pos.x += (dx / d) * stepLen;
      e.pos.y += (dy / d) * stepLen;
    }
  }

  _updateGroundEnemy(e, dt) {
    const state = this.state;
    e.attackCooldown = Math.max(0, e.attackCooldown - dt);
    if (e.trappedUntil > state.time + EPS) {
      e.tauntingId = null;
      e.remainingToExit = this._calcRemaining(e);
      return;
    }

    // 1) 被防火墙阻挡
    if (e.state === 'blocked') {
      const tower = this.towerById(e.blockTowerId);
      if (!tower || tower.removed || tower.hp <= 0) {
        e.blockTowerId = null;
        e.state = 'moving';
        this._rerouteEnemy(e);
      } else {
        this._updateBlocked(e, tower, dt);
        return;
      }
    }

    // 2) 蜜罐诱敌（近战类）
    if (e.def.flags.tauntable && !e.def.flags.ranged && e.def.flags.attacksTowers) {
      const honey = this._findTauntHoneypot(e);
      if (honey) {
        if (e.state === 'siege' || e.state === 'siege-attack') this._clearSiege(e);
        if (!e.offPath) {
          e.offPath = true;
        }
        e.tauntingId = honey.id;
        const hc = this.xy(honey.cell);
        const d = this._dist(e.pos, hc);
        if (d > e.def.attackRange - 0.05) {
          const sp = this._enemySpeed(e);
          const stepLen = Math.min(d - (e.def.attackRange - 0.1), sp * dt);
          if (stepLen > 0) {
            e.pos.x += ((hc.x - e.pos.x) / d) * stepLen;
            e.pos.y += ((hc.y - e.pos.y) / d) * stepLen;
          }
          this._syncOffPathCell(e);
        } else if (e.attackCooldown <= EPS) {
          this._enemyMeleeTower(e, honey);
          e.attackCooldown = e.def.attackInterval;
        }
        e.remainingToExit = this._calcRemaining(e);
        return;
      } else {
        e.tauntingId = null;
        if (e.offPath) {
          e.offPath = false;
          e.cell = this._nearestWalkableCell(e.pos, state.field);
          this._rerouteEnemy(e);
        }
      }
    }

    // 3) 洪泛团围攻被隔离节点
    if (e.def.flags.siege) {
      if (e.state === 'siege' || e.state === 'siege-attack') {
        const ns = state.nodeStates.get(e.siegeNodeCell);
        if (!ns || !ns.isoType) {
          this._clearSiege(e);
          e.cell = this._nearestWalkableCell(e.pos, state.field);
          this._rerouteEnemy(e);
        } else {
          this._updateSiege(e, dt);
          return;
        }
      } else {
        const target = this._findSiegeNode(e);
        if (target) {
          this._startSiege(e, target);
        }
      }
    }

    if (e.offPath) {
      e.offPath = false;
      e.cell = this._nearestWalkableCell(e.pos, state.field);
      this._rerouteEnemy(e);
    }

    // 4) 沿路线移动
    this._moveGround(e, dt);

    // 5) 勒索者移动中远程攻击
    if (e.def.flags.ranged && !e.dead && !e.leaked) {
      this._rangedAttack(e);
    }
    e.remainingToExit = this._calcRemaining(e);
  }

  _syncOffPathCell(e) {
    const cell = this._nearestWalkableCell(e.pos, this.state.field);
    if (cell >= 0) {
      e.cell = cell;
      e.nextCell = cell;
    }
  }

  _updateBlocked(e, tower, dt) {
    const state = this.state;
    const tc = this.xy(tower.cell);
    const d = this._dist(e.pos, tc);
    const stopDist = 0.72;
    if (d > stopDist + EPS) {
      const sp = this._enemySpeed(e);
      const stepLen = Math.min(sp * dt, d - stopDist);
      if (stepLen > 0) {
        e.pos.x += ((tc.x - e.pos.x) / d) * stepLen;
        e.pos.y += ((tc.y - e.pos.y) / d) * stepLen;
      }
    } else if (e.attackCooldown <= EPS) {
      this._enemyMeleeTower(e, tower);
      e.attackCooldown = e.def.attackInterval;
    }
    e.remainingToExit = this._calcRemaining(e);
    if (!tower.removed && e.state === 'blocked') e.nextCell = tower.cell;
  }

  _enemyMeleeTower(e, tower) {
    if (!tower || tower.removed) return;
    const def = e.def;
    const dmg = def.damage;
    this._fx('enemyAttack', {
      x: e.pos.x,
      y: e.pos.y,
      tx: tower.cell % this.cols,
      ty: Math.floor(tower.cell / this.cols),
      color: def.color,
      until: this.state.time + 0.18,
    });
    if (tower.type === 'honeypot' && tower.stats.reflect && def.flags.attackRange !== 0) {
      const reflect = dmg * tower.stats.reflect;
      this._damageEnemy(e, reflect, { source: 'reflect', allowPayload: false });
    }
    this._damageTower(tower, dmg, { source: 'enemy' });
  }

  _findTauntHoneypot(e) {
    const state = this.state;
    let best = null;
    let bestD = Infinity;
    for (const t of state.towers) {
      if (t.removed || t.type !== 'honeypot' || t.hp <= 0) continue;
      const c = this.xy(t.cell);
      const d = this._dist(e.pos, c);
      if (d <= t.stats.tauntRadius + EPS && d < bestD) {
        bestD = d;
        best = t;
      }
    }
    return best;
  }

  _rangedAttack(e) {
    if (e.attackCooldown > EPS) return;
    const state = this.state;
    const range = e.def.attackRange;
    let honey = null;
    let honeyD = Infinity;
    let other = null;
    let otherD = Infinity;
    for (const t of state.towers) {
      if (t.removed || t.hp <= 0) continue;
      const c = this.xy(t.cell);
      const d = this._dist(e.pos, c);
      if (d > range + EPS) continue;
      if (t.type === 'honeypot') {
        if (d < honeyD) {
          honeyD = d;
          honey = t;
        }
      } else if (d < otherD) {
        otherD = d;
        other = t;
      }
    }
    const target = honey || other;
    if (!target) return;
    const tc = this.xy(target.cell);
    this._fx('enemyShot', {
      x: e.pos.x,
      y: e.pos.y,
      tx: tc.x,
      ty: tc.y,
      color: e.def.color,
      until: state.time + 0.2,
    });
    this._damageTower(target, e.def.damage, { source: 'ransomware' });
    if (e.def.flags.encrypts && e.def.encryptDuration && target && !target.removed && target.type !== 'honeypot') {
      const before = target.encryptedUntil;
      target.encryptedUntil = Math.max(target.encryptedUntil, state.time + e.def.encryptDuration);
      if (before <= state.time + EPS) {
        this._emit('towerEncrypted', { towerId: target.id, towerType: target.type, duration: e.def.encryptDuration });
      }
    }
    e.attackCooldown = e.def.attackInterval;
  }

  _findSiegeNode(e) {
    const state = this.state;
    const map = this.map;
    let best = null;
    for (const [cell, ns] of state.nodeStates) {
      if (!ns.isoType) continue;
      const nc = this.xy(cell);
      const d = this._dist(e.pos, nc);
      if (d > 3.0 + EPS) continue;
      let adj = -1;
      let adjD = Infinity;
      for (const nb of neighborsOf(map, cell)) {
        if (!isWalkableCell(map, nb, state.terrain)) continue;
        if (!Number.isFinite(state.field.dist[nb])) continue;
        const nbxy = this.xy(nb);
        const dd = Math.hypot(nbxy.x - e.pos.x, nbxy.y - e.pos.y);
        if (dd < adjD) {
          adjD = dd;
          adj = nb;
        }
      }
      if (adj < 0) continue;
      if (!best || d < best.dist - EPS || (Math.abs(d - best.dist) <= EPS && cell < best.cell)) {
        best = { cell, adj, dist: d };
      }
    }
    return best;
  }

  _bfsPath(fromCell, toCell) {
    const map = this.map;
    const terrain = this.state.terrain;
    if (fromCell < 0 || !isWalkableCell(map, fromCell, terrain) || !isWalkableCell(map, toCell, terrain)) return null;
    if (fromCell === toCell) return [fromCell];
    const prev = new Map();
    const q = [fromCell];
    prev.set(fromCell, -1);
    let head = 0;
    while (head < q.length) {
      const cur = q[head++];
      if (cur === toCell) break;
      for (const nb of neighborsOf(map, cur)) {
        if (!isWalkableCell(map, nb, terrain)) continue;
        if (prev.has(nb)) continue;
        prev.set(nb, cur);
        q.push(nb);
      }
    }
    if (!prev.has(toCell)) return null;
    const path = [];
    let cur = toCell;
    while (cur !== -1) {
      path.push(cur);
      cur = prev.get(cur);
    }
    path.reverse();
    return path;
  }

  _startSiege(e, target) {
    const state = this.state;
    let start = e.cell;
    if (start == null || !isWalkableCell(this.map, start, state.terrain)) {
      start = this._nearestWalkableCell(e.pos, state.field);
    }
    const path = this._bfsPath(start, target.adj);
    if (!path || !path.length) return false;
    e.state = path.length <= 1 ? 'siege-attack' : 'siege';
    e.siegeNodeCell = target.cell;
    e.siegeCell = target.adj;
    e.path = path;
    e.seg = 0;
    e.cell = path[0];
    e.nextCell = path[1] ?? path[0];
    e.offPath = false;
    e.tauntingId = null;
    e.exitId = null;
    return true;
  }

  _updateSiege(e, dt) {
    const state = this.state;
    const nodeCell = e.siegeNodeCell;
    const ns = state.nodeStates.get(nodeCell);
    if (!ns || !ns.isoType) {
      this._clearSiege(e);
      return;
    }
    e.attackCooldown = Math.max(0, e.attackCooldown - dt);
    if (e.state === 'siege') {
      if (e.seg >= e.path.length - 1) {
        e.state = 'siege-attack';
        e.nextCell = e.cell;
      } else {
        const target = this.xy(e.path[e.seg + 1]);
        const dx = target.x - e.pos.x;
        const dy = target.y - e.pos.y;
        const d = Math.hypot(dx, dy);
        const sp = e.def.speed * (e.slowUntil > state.time + EPS ? e.slowFactor : 1);
        const stepLen = sp * dt;
        if (d <= stepLen + EPS) {
          e.pos.x = target.x;
          e.pos.y = target.y;
          e.seg++;
          e.cell = e.path[e.seg];
          e.nextCell = e.path[e.seg + 1] ?? e.cell;
          if (e.seg >= e.path.length - 1) {
            e.state = 'siege-attack';
            e.nextCell = e.cell;
          }
        } else {
          e.pos.x += (dx / d) * stepLen;
          e.pos.y += (dy / d) * stepLen;
        }
      }
    }
    if (e.state === 'siege-attack') {
      e.nextCell = e.cell;
      if (e.attackCooldown <= EPS) {
        const nc = this.xy(nodeCell);
        this._fx('enemyAttack', {
          x: e.pos.x,
          y: e.pos.y,
          tx: nc.x,
          ty: nc.y,
          color: e.def.color,
          until: state.time + 0.2,
        });
        this._emit('nodeAttacked', { cell: nodeCell, enemyId: e.id });
        if (ns.isoType === 'isolator') {
          const dmg = e.def.damage * (e.def.flags.nodeBonus || 1);
          ns.hp = Math.max(0, ns.hp - dmg);
          if (ns.hp <= 0) {
            this._endIsolation(nodeCell, 'destroyed');
            state.terrain.nodesClosed.delete(nodeCell);
            this._recomputeTerrain('isolatorDestroyed');
          }
        } else if (ns.isoType === 'tower') {
          const tower = this.towerById(ns.isoId);
          if (tower && !tower.removed) {
            const dmg = e.def.damage * (e.def.flags.nodeBonus || 1);
            this._damageTower(tower, dmg, { source: 'siege' });
          } else {
            this._endIsolation(nodeCell, 'destroyed');
            state.terrain.nodesClosed.delete(nodeCell);
            this._recomputeTerrain('towerGone');
          }
        }
        e.attackCooldown = e.def.attackInterval;
      }
    }
    e.remainingToExit = this._calcRemaining(e);
  }

  _moveGround(e, dt) {
    const state = this.state;
    const map = this.map;
    if (!e.path || !e.path.length) return;
    if (e.seg >= e.path.length - 1) {
      // 位于出口
      this._leakEnemy(e);
      return;
    }
    const nextCell = e.path[e.seg + 1];
    // 防火墙阻挡判定
    if (e.state === 'moving') {
      const blocker = state.towers.find((t) => !t.removed && t.type === 'firewall' && t.cell === nextCell && t.hp > 0);
      if (blocker) {
        let used = 0;
        for (const o of state.enemies) {
          if (o.dead || o.leaked || o.id === e.id) continue;
          if (o.blockTowerId === blocker.id) used += o.def.capacity;
        }
        if (used + e.def.capacity <= blocker.stats.blockCap + EPS) {
          e.blockTowerId = blocker.id;
          e.state = 'blocked';
          e.nextCell = blocker.cell;
          e.offPath = false;
          if (e.def.id === 'trojan') this._revealEnemy(e, 'firewall');
          else if (e.def.id === 'zheYing') this._revealEnemy(e, 'firewall');
          this._emit('enemyBlocked', { enemyId: e.id, enemyType: e.type, towerId: blocker.id, cell: blocker.cell });
          return;
        }
      }
    }
    const target = this.xy(nextCell);
    const dx = target.x - e.pos.x;
    const dy = target.y - e.pos.y;
    const d = Math.hypot(dx, dy);
    const sp = this._enemySpeed(e);
    const stepLen = sp * dt;
    e.cell = e.path[e.seg];
    e.nextCell = nextCell;
    if (d <= stepLen + EPS) {
      e.pos.x = target.x;
      e.pos.y = target.y;
      e.seg++;
      e.cell = e.path[e.seg];
      e.nextCell = e.path[e.seg + 1] ?? e.cell;
      if (e.seg >= e.path.length - 1) {
        this._leakEnemy(e);
        return;
      }
      this._onCellEntered(e, e.cell);
      if (e.dead || e.leaked) return;
    } else if (d > 1e-9) {
      e.pos.x += (dx / d) * stepLen;
      e.pos.y += (dy / d) * stepLen;
    }
    // 当前格/下一格是否旧链路 -> 显形
    if (isEffectiveOld(map, e.cell, state.terrain) || isEffectiveOld(map, e.nextCell, state.terrain)) {
      if (e.def.id === 'trojan' || e.def.id === 'zheYing') this._revealEnemy(e, 'oldLink');
    }
    e.remainingToExit = this._calcRemaining(e);
  }

  _onCellEntered(e, cell) {
    const state = this.state;
    const map = this.map;
    const tile = map.tiles[cell];
    if (!tile) return;
    if (isEffectiveOld(map, cell, state.terrain)) {
      if (e.def.id === 'trojan' || e.def.id === 'zheYing') this._revealEnemy(e, 'oldLink');
    }
    // 蠕虫首次经过直通交换节点时分出 1 名同伴
    if (e.def.flags.copies && e.canCopy && !e.copied && tile.baseType === 'node') {
      const ns = state.nodeStates.get(cell);
      if (ns && !ns.isoType) {
        e.copied = true;
        const field = state.field;
        const r = reconstructPath(map, field, cell);
        if (r && r.path.length) {
          const c = this.xy(cell);
          const clone = {
            ...e,
            id: this._id(),
            hp: e.def.hp,
            maxHp: e.def.hp,
            shield: 0,
            maxShield: 0,
            shieldUntil: 0,
            attackCooldown: 0.35,
            slowUntil: 0,
            slowFactor: 1,
            trappedUntil: 0,
            trapVulnUntil: 0,
            tauntingId: null,
            blockTowerId: null,
            siegeNodeCell: null,
            siegeCell: null,
            offPath: false,
            dead: false,
            leaked: false,
            revealed: false,
            revealUntil: 0,
            copied: false,
            canCopy: false,
            speedMult: 1,
            armor: 0,
            phase: 0,
            lastHitAt: -1,
            pos: { x: c.x + (this._rand() - 0.5) * 0.25, y: c.y + (this._rand() - 0.5) * 0.25 },
            path: r.path.slice(),
            seg: 0,
            cell: r.path[0],
            nextCell: r.path[1] ?? r.path[0],
            exitId: r.exitId,
            remainingToExit: r.path.length - 1,
            state: 'moving',
          };
          state.enemies.push(clone);
          this._emit('wormCopied', { enemyId: e.id, cloneId: clone.id, cell });
          this._fx('copyPing', { x: c.x, y: c.y, until: state.time + 0.4 });
        }
      }
    }
  }

  // ------------------------------------------------------------------ Packer 与 Boss
  _updatePackerAura(e, dt) {
    const state = this.state;
    if (e.trappedUntil > state.time + EPS) return;
    e.auraCooldown = (e.auraCooldown ?? 0.4) - dt;
    if (e.auraCooldown > 0) return;
    const aura = e.def.shieldAura;
    e.auraCooldown = aura.interval;
    let affected = 0;
    for (const o of state.enemies) {
      if (o.dead || o.leaked || o.id === e.id) continue;
      if (this._dist(o.pos, e.pos) > aura.radius + EPS) continue;
      if (o.shield >= aura.max - EPS) {
        o.maxShield = Math.max(o.maxShield || 0, aura.max);
        continue;
      }
      o.maxShield = Math.max(o.maxShield || 0, aura.max);
      o.shield = Math.min(aura.max, o.shield + aura.amount);
      affected++;
      this._fx('shieldLink', { x: e.pos.x, y: e.pos.y, tx: o.pos.x, ty: o.pos.y, until: state.time + 0.35 });
    }
    if (affected) this._emit('packerShield', { enemyId: e.id, affected });
  }

  _checkBossPhase(e) {
    if (!e.def.flags.boss || e.dead) return;
    const state = this.state;
    const ratio = e.hp / e.maxHp;
    if (e.type === 'wanKui') {
      if (e.phase === 0 && ratio <= 0.5 + EPS) {
        e.phase = 1;
        e.speedMult = 1.4;
        e.spawnCooldown = 2.5;
        e.skillCooldown = Math.min(e.skillCooldown ?? 0, 3.0);
        this._emit('bossPhase', { bossType: e.type, phase: 1, enemyId: e.id });
        this._fx('bossPhase', { x: e.pos.x, y: e.pos.y, color: '#ff4d6d', until: state.time + 0.9 });
      }
    } else if (e.type === 'mirage') {
      if (e.phase === 0 && ratio <= 0.5 + EPS) {
        e.phase = 1;
        this._emit('bossPhase', { bossType: e.type, phase: 1, enemyId: e.id });
        this._fx('bossPhase', { x: e.pos.x, y: e.pos.y, radius: 4.5, color: '#c084fc', until: state.time + 0.9 });
        // 路由风暴
        const jammed = [];
        for (const t of state.towers) {
          if (t.removed || t.hp <= 0) continue;
          if (this._dist(this.xy(t.cell), e.pos) > 4.5 + EPS) continue;
          t.shieldHp = 0;
          t.shieldUntil = 0;
          t.jammedUntil = Math.max(t.jammedUntil, state.time + 8);
          jammed.push(t.id);
        }
        this._emit('bossStorm', { bossType: e.type, enemyId: e.id, jammedTowers: jammed, radius: 4.5, duration: 8 });
      }
    } else if (e.type === 'zheYing') {
      if (e.phase === 0 && ratio <= 0.66 + EPS) {
        e.phase = 1;
        e.armor = 0.25;
        this._emit('bossPhase', { bossType: e.type, phase: 1, enemyId: e.id });
        this._fx('bossPhase', { x: e.pos.x, y: e.pos.y, color: '#ffb347', until: state.time + 0.9 });
        this._spawnAddsAroundBoss(e, 'trojan', 3);
      }
      if (e.phase === 1 && ratio <= 0.33 + EPS) {
        e.phase = 2;
        e.armor = 0;
        e.speedMult = 1.15;
        e.skillCooldown = 1.6;
        this._emit('bossPhase', { bossType: e.type, phase: 2, enemyId: e.id });
        this._fx('bossPhase', { x: e.pos.x, y: e.pos.y, color: '#ff523d', until: state.time + 0.9 });
      }
    }
  }

  _spawnAddsAroundBoss(e, type, count) {
    const state = this.state;
    const map = this.map;
    const startCell = this._nearestWalkableCell(e.pos, state.field);
    if (startCell < 0) return;
    const r = reconstructPath(map, state.field, startCell);
    if (!r) return;
    for (let i = 0; i < count; i++) {
      const def = ENEMY_DEFS[type];
      const id = this._id();
      const path = r.path.slice();
      const cnt = path.length;
      const seg = Math.min(1, cnt - 1);
      const c = this.xy(path[seg]);
      const unit = {
        id,
        type,
        def,
        entranceId: e.entranceId,
        spawnEntrance: e.entranceId,
        isBoss: false,
        hp: def.hp,
        maxHp: def.hp,
        shield: 0,
        maxShield: 0,
        attackCooldown: 0.5 + i * 0.15,
        slowUntil: 0,
        slowFactor: 1,
        trappedUntil: 0,
        trapVulnUntil: 0,
        tauntingId: null,
        blockTowerId: null,
        siegeNodeCell: null,
        siegeCell: null,
        offPath: false,
        dead: false,
        leaked: false,
        revealed: type === 'worm',
        revealUntil: 0,
        copied: true,
        canCopy: false,
        speedMult: 1,
        armor: 0,
        phase: 0,
        lastHitAt: -1,
        remainingToExit: cnt - 1 - seg,
        pos: { x: c.x + (this._rand() - 0.5) * 0.5, y: c.y + (this._rand() - 0.5) * 0.5 },
        path,
        seg,
        cell: path[seg],
        nextCell: path[seg + 1] ?? path[seg],
        exitId: r.exitId,
        state: 'moving',
      };
      state.enemies.push(unit);
    }
    this._emit('bossAdds', { bossType: e.type, addType: type, count });
  }

  _updateBoss(e, dt) {
    const state = this.state;
    e.skillCooldown = Math.max(0, (e.skillCooldown ?? 0) - dt);
    const center = e.pos;
    if (e.type === 'wanKui') {
      if (e.phase === 1) {
        e.spawnCooldown = (e.spawnCooldown ?? 0) - dt;
        if (e.spawnCooldown <= 0) {
          e.spawnCooldown = 5.0;
          this._spawnAddsAroundBoss(e, 'worm', 2);
        }
      }
      if (e.skillCooldown <= EPS) {
        const pending = state.bossActions.some((a) => a.kind === 'surge' && a.bossId === e.id);
        if (pending) {
          e.skillCooldown = 1.0;
        } else {
          const nodes = [];
          for (const [cell, ns] of state.nodeStates) {
            if (!ns.isoType) continue;
            if (this._dist(this.xy(cell), center) <= 5.0 + EPS) nodes.push(cell);
          }
          if (!nodes.length) {
            e.skillCooldown = 2.0;
          } else {
            state.bossActions.push({
              id: this._id(),
              kind: 'surge',
              bossId: e.id,
              bossType: e.type,
              nodes,
              createdAt: state.time,
              applyAt: state.time + 1.8,
              applied: false,
              duration: 0,
            });
            e.skillCooldown = 9.0;
            this._emit('bossWarning', { bossType: e.type, kind: 'surge', nodes: nodes.slice(), delay: 1.8 });
          }
        }
      }
    } else if (e.type === 'mirage' || e.type === 'zheYing') {
      const kind = e.type === 'mirage' ? 'blackhole' : 'lock';
      if (e.type === 'zheYing' && e.phase < 2) return;
      if (e.skillCooldown <= EPS) {
        const active = state.bossActions.some((a) => a.kind === kind && a.bossId === e.id);
        if (active) {
          e.skillCooldown = 2.0;
        } else {
          const tiles = this._findBossLockTiles(e, 3, kind);
          if (tiles && tiles.length) {
            const duration = e.type === 'mirage' ? 9.0 : 10.0;
            const delay = 2.0;
            state.bossActions.push({
              id: this._id(),
              kind,
              bossId: e.id,
              bossType: e.type,
              tiles: tiles.slice(),
              createdAt: state.time,
              applyAt: state.time + delay,
              applied: false,
              duration,
            });
            e.skillCooldown = e.type === 'mirage' ? 11.0 : 11.0;
            this._emit('bossWarning', {
              bossType: e.type,
              kind,
              tiles: tiles.slice(),
              delay,
              message: e.type === 'mirage' ? '蜃楼正在编织伪路由黑洞' : '蛰影准备锁死运维环链路',
            });
          } else {
            e.skillCooldown = 2.0;
          }
        }
      }
    }
  }

  _findBossLockTiles(e, maxLen, kind = 'blackhole') {
    const state = this.state;
    const map = this.map;
    if (!e.path || !e.path.length) return null;
    const occupied = this._groundOccupied();
    const pending = new Set();
    for (const a of state.bossActions) if (a.tiles) for (const c of a.tiles) pending.add(c);
    const eligible = (cell) => {
      const tile = map.tiles[cell];
      if (!tile || (tile.baseType !== 'link' && tile.baseType !== 'old')) return false;
      if (!isWalkableCell(map, cell, state.terrain)) return false;
      if (this.towerAtCell(cell)) return false;
      if (pending.has(cell)) return false;
      return true;
    };
    const tryWindows = (cells) => {
      for (let len = maxLen; len >= 1; len--) {
        for (let i = 0; i + len <= cells.length; i++) {
          const win = cells.slice(i, i + len);
          if (win.some((c) => !eligible(c))) continue;
          const res = evaluateTerrainChange(map, state.terrain, state.routes, { blockCells: win }, occupied);
          if (res.ok) return win;
        }
      }
      return null;
    };
    // 1) 前方连续链路
    const ahead = [];
    for (let i = e.seg + 2; i < e.path.length - 1 && ahead.length < maxLen + 2; i++) {
      const cell = e.path[i];
      if (!eligible(cell)) break;
      ahead.push(cell);
    }
    if (ahead.length) {
      const r = tryWindows(ahead.slice(0, maxLen + 1));
      if (r) return r;
    }
    // 2) 附近其他链路（避免 Boss 临近出口时无技能可用）
    const near = [];
    for (const t of map.tiles) {
      if (!eligible(t.idx)) continue;
      if (this._dist(t, e.pos) > 5.0 + EPS) continue;
      near.push({ cell: t.idx, d: this._dist(t, e.pos) });
    }
    near.sort((a, b) => a.d - b.d || a.cell - b.cell);
    for (const n of near) {
      const res = evaluateTerrainChange(map, state.terrain, state.routes, { blockCells: [n.cell] }, occupied);
      if (res.ok) return [n.cell];
    }
    return null;
  }
}

export function createGame(mapId, opts = {}) {
  return new Game(mapId, opts);
}

/** 供 UI/测试读取某波按入口汇总的敌人编成 */
export function waveForecast(waveDef, map) {
  const out = {};
  if (!waveDef) return out;
  for (const gr of waveDef.groups) {
    if (!out[gr.entrance]) out[gr.entrance] = {};
    out[gr.entrance][gr.type] = (out[gr.entrance][gr.type] || 0) + gr.count;
  }
  return out;
}