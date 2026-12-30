/**
 * Pure deterministic simulation engine for 《网络安全攻防战》.
 * Strictly zero Math.random() / Date.now() / performance.now() calls inside step(dt).
 */
import {
  BOSS_DEFS,
  ENEMY_DEFS,
  ENTRY_COLORS,
  GAME_CONSTANTS,
  ITEM_DEFS,
  TOWER_DEFS,
} from './data.js';
import { MAPS } from './maps.js';
import {
  computeAllEntryRoutes,
  evaluateRoutingChange,
  FACING_VECS,
  getDirectionalZone,
  getNearestExit,
  isBasePassable,
  isInDirectionalZone,
  tileKey,
} from './pathfinding.js';
import { SeededRNG } from './prng.js';

const ORTHO = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

export class GameEngine {
  constructor(mapId = 'enterprise', options = {}) {
    this.rng = new SeededRNG(options.seed ?? 0x42c0de19);
    this.onEvent = options.onEvent || (() => {});
    this.loadMap(mapId, options.seed ?? 0x42c0de19);
  }

  loadMap(mapId, seed = 0x42c0de19) {
    const map = MAPS[mapId];
    if (!map) throw new Error(`Unknown map: ${mapId}`);
    this.mapId = mapId;
    this.map = map;
    this.rng.reset(seed);

    this.time = 0;
    this.phase = 'playing'; // 'playing' | 'victory' | 'defeat'
    this.paused = false;
    this.speed = 1;

    this.compute = map.startingCompute;
    this.intel = map.startingIntel;
    this.coreHp = map.maxCoreHp;
    this.maxCoreHp = map.maxCoreHp;
    this.computeTrickleAccum = 0;

    this.nextId = 1;
    this.towers = [];
    this.enemies = [];
    this.isolators = []; // temporary Emergency Isolators on nodes
    this.downgrades = []; // { x, z, radius, remaining, duration }
    this.blackholes = []; // { x, z, remaining, duration, warning, pending }
    this.lockdowns = []; // { x, z, remaining, duration, warning, pending }
    this.nodeCooldowns = {}; // tileKey -> remaining seconds
    this.nodeHoldTimers = {}; // tileKey -> elapsed hold seconds during combat

    this.itemCooldowns = { isolator: 0, downgrade: 0, restore: 0 };

    // Wave management
    this.waveIndex = -1; // 0-based active wave, -1 before wave 1 starts
    this.waveState = 'prep'; // 'prep' | 'spawning' | 'clearing' | 'done'
    this.waveTimer = 5.5;
    this.spawnQueue = []; // [{ timeOffset, entry, type }]
    this.waveElapsed = 0;
    this.seenEnemyTypes = new Set();

    // Dynamic routing caches
    this.isolatedKeys = new Set();
    this.blackholeKeys = new Set();
    this.lockdownKeys = new Set();
    this.downgradedKeys = new Set();
    this.field = null;
    this.routes = {};
    this.prevRoutes = {};
    this.routeFlashTimer = 0;
    this.changedRouteEntries = new Set();

    // Transient 3D FX lists (deterministic!)
    this.projectiles = [];
    this.beams = [];
    this.rings = [];
    this.particles = [];
    this.floatTexts = [];
    this.logs = [];
    this.toasts = [];
    this.screenShake = 0;

    // Stats for Event Report
    this.stats = {
      kills: 0,
      killsByType: {},
      towersBuilt: 0,
      towersLost: 0,
      reroutes: 0,
      intelEarned: map.startingIntel,
      computeEarned: map.startingCompute,
      itemsUsed: 0,
      skillsUsed: 0,
      breaches: 0,
      peakEnemies: 0,
      damageByTower: {}, // towerId -> { name, dmg, heals }
    };

    this.rebuildRouting(false);
    this.addLog(`守护进程就绪：载入拓扑【${map.name}】，入口链路全部连通。`, 'info');
  }

  emit(type, payload = {}) {
    this.onEvent({ type, time: this.time, ...payload });
  }

  addLog(text, level = 'info') {
    this.logs.unshift({ id: this.nextId++, time: this.time, text, level });
    if (this.logs.length > 40) this.logs.pop();
  }

  pushToast(text, level = 'info', duration = 3.2) {
    this.toasts.push({ id: this.nextId++, text, level, remaining: duration, duration });
    if (this.toasts.length > 5) this.toasts.shift();
  }

  pushFloat(x, y, z, text, color = '#ffffff', size = 1.0) {
    this.floatTexts.push({ id: this.nextId++, x, y, z, text, color, size, age: 0, duration: 1.05 });
    if (this.floatTexts.length > 60) this.floatTexts.shift();
  }

  spawnRing(x, y, z, radius, color, duration = 0.65, width = 0.14) {
    this.rings.push({ id: this.nextId++, x, y, z, radius, color, age: 0, duration, width });
  }

  spawnBeam(x1, y1, z1, x2, y2, z2, color, duration = 0.16, width = 0.08) {
    this.beams.push({ id: this.nextId++, x1, y1, z1, x2, y2, z2, color, age: 0, duration, width });
  }

  spawnParticles(x, y, z, color, count = 8, speed = 2.6, size = 0.11, duration = 0.55) {
    for (let i = 0; i < count; i++) {
      const a = this.rng.range(0, Math.PI * 2);
      const elev = this.rng.range(0.25, 1.05);
      const spd = this.rng.range(speed * 0.45, speed * 1.15);
      this.particles.push({
        x, y, z,
        vx: Math.cos(a) * spd,
        vy: elev * spd,
        vz: Math.sin(a) * spd,
        color,
        size: size * this.rng.range(0.75, 1.3),
        age: 0,
        duration: duration * this.rng.range(0.7, 1.2),
      });
    }
    if (this.particles.length > 260) {
      this.particles.splice(0, this.particles.length - 260);
    }
  }

  getTile(x, z) {
    if (x < 0 || x >= this.map.width || z < 0 || z >= this.map.height) return null;
    return this.map.tiles[z][x];
  }

  getTowerAt(x, z) {
    return this.towers.find((t) => !t.dead && t.x === x && t.z === z) || null;
  }

  getIsolatorAt(x, z) {
    return this.isolators.find((iso) => !iso.dead && iso.x === x && iso.z === z) || null;
  }

  isNodeOccupied(x, z) {
    return Boolean(this.getTowerAt(x, z) || this.getIsolatorAt(x, z));
  }

  getRoutingState(overrides = {}) {
    return {
      isolatedKeys: overrides.isolatedKeys ?? this.isolatedKeys,
      blackholeKeys: overrides.blackholeKeys ?? this.blackholeKeys,
      lockdownKeys: overrides.lockdownKeys ?? this.lockdownKeys,
      downgradedKeys: overrides.downgradedKeys ?? this.downgradedKeys,
    };
  }

  syncTerrainSets() {
    const iso = new Set();
    for (const t of this.towers) {
      if (t.dead) continue;
      const tile = this.getTile(t.x, t.z);
      if (tile && tile.type === 'node') iso.add(tileKey(t.x, t.z));
    }
    for (const item of this.isolators) {
      if (!item.dead) iso.add(tileKey(item.x, item.z));
    }
    this.isolatedKeys = iso;

    const bh = new Set();
    for (const b of this.blackholes) {
      if (!b.pending && b.remaining > 0) bh.add(tileKey(b.x, b.z));
    }
    this.blackholeKeys = bh;

    const ld = new Set();
    for (const l of this.lockdowns) {
      if (!l.pending && l.remaining > 0) ld.add(tileKey(l.x, l.z));
    }
    this.lockdownKeys = ld;

    const dg = new Set();
    for (const d of this.downgrades) {
      if (d.remaining <= 0) continue;
      for (let z = 0; z < this.map.height; z++) {
        for (let x = 0; x < this.map.width; x++) {
          const tile = this.map.tiles[z][x];
          if ((tile.type === 'link' || tile.type === 'node') && Math.hypot(x - d.x, z - d.z) <= d.radius) {
            dg.add(tileKey(x, z));
          }
        }
      }
    }
    this.downgradedKeys = dg;
  }

  rebuildRouting(trackChange = true) {
    const oldRoutes = this.routes;
    this.syncTerrainSets();
    const { field, routes } = computeAllEntryRoutes(this.map, this.getRoutingState());
    this.field = field;
    this.prevRoutes = oldRoutes;
    this.routes = routes;

    if (trackChange) {
      const changed = new Set();
      for (const id of Object.keys(this.map.entries)) {
        const a = oldRoutes[id];
        const b = routes[id];
        if (!a || !b || a.exitId !== b.exitId || a.path.length !== b.path.length ||
          a.path.some((p, i) => p.x !== b.path[i].x || p.z !== b.path[i].z)) {
          changed.add(id);
        }
      }
      if (changed.size > 0) {
        this.changedRouteEntries = changed;
        this.routeFlashTimer = 2.6;
        this.stats.reroutes++;
        this.emit('reroute', { entries: Array.from(changed) });
      }
    }

    // Ensure every alive ground enemy keeps moving smoothly along new flow field
    for (const e of this.enemies) {
      if (e.dead || e.flying || e.reached) continue;
      const gx = Math.max(0, Math.min(this.map.width - 1, Math.round(e.x)));
      const gz = Math.max(0, Math.min(this.map.height - 1, Math.round(e.z)));
      if (!Number.isFinite(this.field.dist[gz][gx])) {
        // Nudge toward nearest finite neighbor (never traps on tile edge)
        let best = null;
        let bestD = Infinity;
        for (const [dx, dz] of ORTHO) {
          const nx = gx + dx;
          const nz = gz + dz;
          if (nx >= 0 && nx < this.map.width && nz >= 0 && nz < this.map.height) {
            const dd = this.field.dist[nz][nx];
            if (Number.isFinite(dd) && Math.hypot(e.x - nx, e.z - nz) < bestD) {
              bestD = Math.hypot(e.x - nx, e.z - nz);
              best = { x: nx, z: nz };
            }
          }
        }
        if (best) {
          e.x = e.x + (best.x - e.x) * 0.45;
          e.z = e.z + (best.z - e.z) * 0.45;
        }
      }
      // Reset flood detour if its target disappeared
      if (e.detourTarget && !this.isolatedKeys.has(tileKey(e.detourTarget.x, e.detourTarget.z))) {
        e.detourTarget = null;
        e.detourGoalTile = null;
      }
    }
  }

  getTowerStats(tower) {
    const def = TOWER_DEFS[tower.type];
    if (tower.level === 1) {
      return { ...def.levels[1], skill: def.skill || null, name: def.name, branchName: null };
    }
    if (def.levels[2].branchChoice) {
      const br = def.levels[2].branches[tower.branch] || Object.values(def.levels[2].branches)[0];
      return {
        ...def.levels[1],
        ...br,
        skill: def.skill
          ? {
            ...def.skill,
            cooldown: br.skillCooldown ?? def.skill.cooldown,
            duration: br.skillDuration ?? def.skill.duration,
          }
          : null,
        name: def.name,
        branchName: br.name,
      };
    }
    return {
      ...def.levels[1],
      ...def.levels[2],
      skill: def.skill
        ? {
          ...def.skill,
          shield: def.levels[2].skillShield ?? def.skill.shield,
        }
        : null,
      name: def.name,
      branchName: null,
    };
  }

  getPlacementCost(towerType, tile) {
    const def = TOWER_DEFS[towerType];
    if (!def) return { compute: 0, intel: 0 };
    const intel = tile && tile.type === 'node' ? def.costIntelNode : 0;
    return { compute: def.costCompute, intel };
  }

  previewPlacement(towerType, x, z, facing = 0) {
    const def = TOWER_DEFS[towerType];
    const tile = this.getTile(x, z);
    if (!def || !tile) {
      return { valid: false, reason: '超出战场网格', tile: null, routes: null, changedEntries: [] };
    }
    if (!def.placement.includes(tile.type)) {
      return {
        valid: false,
        reason: `【${def.name}】仅可部署于：${def.placementText}`,
        tile,
        routes: null,
        changedEntries: [],
      };
    }
    if (this.getTowerAt(x, z) || this.getIsolatorAt(x, z)) {
      return { valid: false, reason: '该位置已有设备运行', tile, routes: null, changedEntries: [] };
    }
    const k = tileKey(x, z);
    if (this.blackholeKeys.has(k) || this.lockdownKeys.has(k)) {
      return { valid: false, reason: '异常封锁区域，无法部署', tile, routes: null, changedEntries: [] };
    }
    if (tile.type === 'node' && (this.nodeCooldowns[k] || 0) > 0) {
      return {
        valid: false,
        reason: `节点旁路冷却中（剩余 ${this.nodeCooldowns[k].toFixed(1)}s）`,
        tile,
        routes: null,
        changedEntries: [],
      };
    }

    const cost = this.getPlacementCost(towerType, tile);
    let canAfford = true;
    let affordReason = '';
    if (this.compute < cost.compute) {
      canAfford = false;
      affordReason = `算力不足（需 ${cost.compute}）`;
    } else if (this.intel < cost.intel) {
      canAfford = false;
      affordReason = `情报不足（需 ${cost.intel}）`;
    }

    // Evaluate routing change if node
    let routing = { valid: true, blockedEntries: [], trappedEnemies: [], changedEntries: [], routes: null, reason: '' };
    if (tile.type === 'node') {
      const nextIso = new Set(this.isolatedKeys);
      nextIso.add(k);
      routing = evaluateRoutingChange(
        this.map,
        this.getRoutingState({ isolatedKeys: nextIso }),
        this.routes,
        this.enemies.filter((e) => !e.dead && !e.flying && !e.reached),
      );
    }

    const st = def.levels[1];
    const zoneTiles = def.directional
      ? getDirectionalZone(x, z, facing, st.rangeForward, st.rangeSide)
      : null;

    const valid = routing.valid && canAfford;
    return {
      valid,
      routingValid: routing.valid,
      reason: !routing.valid ? routing.reason : affordReason,
      cost,
      tile,
      zoneTiles,
      range: st.range ?? st.detectRadius ?? st.lureRadius ?? 0,
      blockedEntries: routing.blockedEntries,
      changedEntries: routing.changedEntries,
      routes: tile.type === 'node' ? routing.routes : null,
      trappedEnemies: routing.trappedEnemies,
    };
  }

  placeTower(towerType, x, z, facing = 0, options = {}) {
    const bypassCost = Boolean(options.free);
    const preview = this.previewPlacement(towerType, x, z, facing);
    if (!preview.valid && !(bypassCost && preview.routingValid)) {
      if (!options.silent) {
        this.pushToast(preview.reason || '无法部署', 'warn', 2.8);
        this.emit('reject', { reason: preview.reason });
      }
      return null;
    }

    const def = TOWER_DEFS[towerType];
    if (!bypassCost) {
      this.compute -= preview.cost.compute;
      this.intel -= preview.cost.intel;
    }
    const baseHp = def.levels[1].hp;
    const tower = {
      id: this.nextId++,
      type: towerType,
      x,
      z,
      level: 1,
      branch: null,
      facing: ((facing % 4) + 4) % 4,
      hp: baseHp,
      maxHp: baseHp,
      shield: 0,
      encryptedTimer: 0,
      attackCooldown: 0,
      skillCooldown: 0,
      recoil: 0,
      hitFlash: 0,
      buildAnim: 0,
      outOfCombatTimer: 0,
      aimAngle: FACING_VECS[((facing % 4) + 4) % 4].angle,
      dead: false,
      totalDamage: 0,
      totalHeals: 0,
      kills: 0,
      investedCompute: bypassCost ? 0 : preview.cost.compute,
      isNodeIsolator: preview.tile.type === 'node',
      blockedCount: 0,
    };
    this.towers.push(tower);
    this.stats.towersBuilt++;
    this.stats.damageByTower[tower.id] = { name: def.name, dmg: 0, heals: 0 };

    if (tower.isNodeIsolator) {
      this.rebuildRouting(true);
      this.spawnRing(x, 0.25, z, 1.45, '#f4b14b', 0.65, 0.16);
      this.addLog(`节点【${preview.tile.label || preview.tile.id}】已被【${def.name}】隔离，流量重新收敛。`, 'warn');
      this.emit('isolate', { x, z, tower });
    } else {
      this.spawnRing(x, preview.tile.type === 'platform' ? GAME_CONSTANTS.PLATFORM_HEIGHT + 0.08 : 0.16, z, 0.85, def.accent, 0.45, 0.10);
      this.addLog(`部署【${def.name}】于 (${x},${z})。`, 'info');
      this.emit('deploy', { x, z, tower });
    }
    this.spawnParticles(x, preview.tile.type === 'platform' ? 0.8 : 0.35, z, def.accent, 10, 2.2, 0.09, 0.45);
    return tower;
  }

  upgradeTower(towerId, branchId = null) {
    const tower = this.towers.find((t) => t.id === towerId && !t.dead);
    if (!tower || tower.level >= 2) return false;
    const def = TOWER_DEFS[tower.type];
    let costC = 0;
    let costI = 0;
    let newHp = tower.maxHp;
    let label = `${def.name} Lv2`;

    if (def.levels[2].branchChoice) {
      const br = def.levels[2].branches[branchId];
      if (!br) return false;
      costC = br.costCompute;
      costI = br.costIntel;
      newHp = br.hp;
      label = `${def.name} · ${br.name}`;
    } else {
      costC = def.levels[1].upgradeCompute;
      costI = def.levels[1].upgradeIntel || 0;
      newHp = def.levels[2].hp;
    }

    if (this.compute < costC || this.intel < costI) {
      const msg = this.compute < costC ? `算力不足（需 ${costC}）` : `情报不足（需 ${costI}）`;
      this.pushToast(msg, 'warn', 2.4);
      this.emit('reject', { reason: msg });
      return false;
    }

    this.compute -= costC;
    this.intel -= costI;
    tower.investedCompute += costC;
    const hpRatio = tower.hp / tower.maxHp;
    tower.level = 2;
    tower.branch = branchId;
    tower.maxHp = newHp;
    tower.hp = Math.min(newHp, Math.max(tower.hp + (newHp - tower.hp) * 0.65, newHp * hpRatio));
    tower.buildAnim = 0.25;
    if (this.stats.damageByTower[tower.id]) {
      this.stats.damageByTower[tower.id].name = label;
    }
    const ty = this.getTile(tower.x, tower.z)?.type === 'platform' ? 0.85 : 0.4;
    this.spawnRing(tower.x, ty, tower.z, 1.35, def.accent, 0.6, 0.14);
    this.spawnParticles(tower.x, ty, tower.z, '#ffda6b', 14, 2.8, 0.10, 0.55);
    this.pushFloat(tower.x, ty + 0.9, tower.z, `升级: ${label}`, '#ffe285', 1.1);
    this.addLog(`设备升级完成：【${label}】已投入运行。`, 'ok');
    this.emit('upgrade', { tower });
    return true;
  }

  withdrawTower(towerId) {
    const tower = this.towers.find((t) => t.id === towerId && !t.dead);
    if (!tower) return false;
    const def = TOWER_DEFS[tower.type];
    const refund = Math.floor(tower.investedCompute * GAME_CONSTANTS.REFUND_RATIO);
    this.compute += refund;
    this.stats.computeEarned += refund;
    tower.dead = true;
    for (const e of this.enemies) {
      if (e.blockedBy === tower.id) e.blockedBy = null;
    }
    const tile = this.getTile(tower.x, tower.z);
    if (tower.isNodeIsolator) {
      this.nodeCooldowns[tileKey(tower.x, tower.z)] = GAME_CONSTANTS.NODE_REISOLATE_COOLDOWN;
      this.nodeHoldTimers[tileKey(tower.x, tower.z)] = 0;
      this.rebuildRouting(true);
      this.addLog(`撤下节点【${tile.label || tile.id}】上的【${def.name}】，节点恢复直通并进入冷却。`, 'info');
      this.emit('bypass', { x: tower.x, z: tower.z, destroyed: false });
    } else {
      this.addLog(`撤下【${def.name}】，退还 ${refund} 算力。`, 'info');
    }
    this.pushFloat(tower.x, 1.1, tower.z, `+${refund} 算力`, '#68f2c2', 1.0);
    this.emit('withdraw', { tower, refund });
    return true;
  }

  triggerTowerSkill(towerId) {
    const tower = this.towers.find((t) => t.id === towerId && !t.dead);
    if (!tower) return false;
    const st = this.getTowerStats(tower);
    if (!st.skill) return false;
    if (tower.encryptedTimer > 0) {
      this.pushToast('设备已加密，无法释放技能', 'warn', 2.4);
      this.emit('reject', { reason: 'encrypted' });
      return false;
    }
    if (tower.skillCooldown > 0) {
      this.pushToast(`技能冷却中（${tower.skillCooldown.toFixed(1)}s）`, 'warn', 2.0);
      return false;
    }

    tower.skillCooldown = st.skill.cooldown;
    this.stats.skillsUsed++;

    if (tower.type === 'honeypot') {
      const dur = st.skill.duration;
      const rad = st.skill.radius;
      let caught = 0;
      for (const e of this.enemies) {
        if (e.dead || e.flying || e.reached) continue;
        if (Math.hypot(e.x - tower.x, e.z - tower.z) <= rad) {
          e.snaredTimer = Math.max(e.snaredTimer, dur);
          if (st.revealOnSkill && !e.revealed) {
            e.revealed = true;
            this.pushFloat(e.x, 1.25, e.z, '已显形', '#ffd166', 0.95);
          }
          if (st.silenceOnSkill) {
            e.silencedTimer = Math.max(e.silencedTimer, dur);
          }
          this.damageEnemy(e, 24, tower, false);
          caught++;
        }
      }
      this.spawnRing(tower.x, 0.25, tower.z, rad, '#ffbf3b', 0.72, 0.16);
      this.spawnParticles(tower.x, 0.45, tower.z, '#ffbf3b', 16, 3.0, 0.10, 0.55);
      this.pushFloat(tower.x, 1.35, tower.z, `诱捕 ×${caught}`, '#ffd166', 1.15);
      this.addLog(`蜜罐发动「诱捕」，困住 ${caught} 个目标。`, 'ok');
      this.emit('skill-trap', { tower, caught });
      return true;
    }

    if (tower.type === 'repair') {
      const rad = st.skill.radius;
      const shieldVal = st.skill.shield ?? 200;
      let affected = 0;
      let decrypted = 0;
      for (const ally of this.towers) {
        if (ally.dead) continue;
        if (Math.hypot(ally.x - tower.x, ally.z - tower.z) <= rad) {
          ally.shield = Math.max(ally.shield, shieldVal);
          if (ally.encryptedTimer > 0) {
            ally.encryptedTimer = 0;
            decrypted++;
            this.pushFloat(ally.x, 1.55, ally.z, '解除加密', '#7cffd4', 1.05);
          }
          this.spawnRing(ally.x, this.getTile(ally.x, ally.z)?.type === 'platform' ? 0.72 : 0.28, ally.z, 0.85, '#42e39a', 0.55, 0.12);
          affected++;
        }
      }
      this.spawnRing(tower.x, 0.78, tower.z, rad, '#42e39a', 0.85, 0.18);
      this.spawnParticles(tower.x, 0.95, tower.z, '#52ffc1', 20, 3.4, 0.11, 0.6);
      this.pushFloat(tower.x, 1.65, tower.z, `冗余切换 (+${shieldVal}盾)`, '#52ffc1', 1.15);
      this.addLog(`修复进程执行「冗余切换」：护盾覆盖 ${affected} 座设备，解除加密 ${decrypted} 处。`, 'ok');
      this.emit('skill-failover', { tower, affected, decrypted });
      return true;
    }
    return false;
  }

  previewItem(itemId, x, z) {
    const def = ITEM_DEFS[itemId];
    const tile = this.getTile(x, z);
    if (!def || !tile) return { valid: false, reason: '超出战场', routes: null, changedEntries: [] };
    if ((this.itemCooldowns[itemId] || 0) > 0) {
      return { valid: false, reason: `冷却中（${this.itemCooldowns[itemId].toFixed(1)}s）`, tile, routes: null, changedEntries: [] };
    }
    const costOk = def.costType === 'intel' ? this.intel >= def.cost : this.compute >= def.cost;
    const affordMsg = costOk ? '' : (def.costType === 'intel' ? `情报不足（需 ${def.cost}）` : `算力不足（需 ${def.cost}）`);

    if (itemId === 'isolator') {
      if (tile.type !== 'node') return { valid: false, reason: '仅可投入直通交换节点', tile, routes: null, changedEntries: [] };
      const k = tileKey(x, z);
      if (this.isNodeOccupied(x, z)) return { valid: false, reason: '节点已被占用', tile, routes: null, changedEntries: [] };
      if ((this.nodeCooldowns[k] || 0) > 0) return { valid: false, reason: `节点冷却中（${this.nodeCooldowns[k].toFixed(1)}s）`, tile, routes: null, changedEntries: [] };
      const nextIso = new Set(this.isolatedKeys);
      nextIso.add(k);
      const routing = evaluateRoutingChange(
        this.map,
        this.getRoutingState({ isolatedKeys: nextIso }),
        this.routes,
        this.enemies.filter((e) => !e.dead && !e.flying && !e.reached),
      );
      return {
        valid: costOk && routing.valid,
        routingValid: routing.valid,
        reason: !routing.valid ? routing.reason : affordMsg,
        tile,
        routes: routing.routes,
        changedEntries: routing.changedEntries,
        blockedEntries: routing.blockedEntries,
      };
    }

    if (itemId === 'downgrade') {
      if (tile.type !== 'link' && tile.type !== 'legacy' && tile.type !== 'node') {
        return { valid: false, reason: '请投放到链路或节点区域', tile, routes: null, changedEntries: [] };
      }
      const nextDg = new Set(this.downgradedKeys);
      for (let dz = 0; dz < this.map.height; dz++) {
        for (let dx = 0; dx < this.map.width; dx++) {
          const t = this.map.tiles[dz][dx];
          if ((t.type === 'link' || t.type === 'node') && Math.hypot(dx - x, dz - z) <= def.radius) {
            nextDg.add(tileKey(dx, dz));
          }
        }
      }
      const routing = evaluateRoutingChange(
        this.map,
        this.getRoutingState({ downgradedKeys: nextDg }),
        this.routes,
        [],
      );
      return {
        valid: costOk,
        routingValid: true,
        reason: affordMsg,
        tile,
        range: def.radius,
        routes: routing.routes,
        changedEntries: routing.changedEntries,
      };
    }

    if (itemId === 'restore') {
      const tower = this.getTowerAt(x, z);
      if (!tower) return { valid: false, reason: '请选择一座已部署友塔', tile, routes: null, changedEntries: [] };
      return { valid: costOk, routingValid: true, reason: affordMsg, tile, tower, routes: null, changedEntries: [] };
    }

    return { valid: false, reason: '未知道具', tile, routes: null, changedEntries: [] };
  }

  useItem(itemId, x, z, options = {}) {
    const def = ITEM_DEFS[itemId];
    const preview = this.previewItem(itemId, x, z);
    if (!preview.valid && !(options.free && preview.routingValid)) {
      if (!options.silent) {
        this.pushToast(preview.reason || '道具无法使用', 'warn', 2.6);
        this.emit('reject', { reason: preview.reason });
      }
      return false;
    }

    if (!options.free) {
      if (def.costType === 'intel') this.intel -= def.cost;
      else this.compute -= def.cost;
      this.itemCooldowns[itemId] = def.cooldown;
    }
    this.stats.itemsUsed++;

    if (itemId === 'isolator') {
      this.isolators.push({
        id: this.nextId++,
        x,
        z,
        hp: def.hp,
        maxHp: def.hp,
        remaining: def.duration,
        duration: def.duration,
        hitFlash: 0,
        dead: false,
      });
      this.rebuildRouting(true);
      this.spawnRing(x, 0.25, z, 1.3, def.accent, 0.6, 0.16);
      this.addLog(`应急隔离器已插入节点 (${x},${z})，有效期 ${def.duration} 秒。`, 'warn');
      this.emit('item-isolator', { x, z });
      return true;
    }

    if (itemId === 'downgrade') {
      this.downgrades.push({
        id: this.nextId++,
        x,
        z,
        radius: def.radius,
        remaining: def.duration,
        duration: def.duration,
      });
      // Immediately reveal camouflaged enemies inside downgraded zone
      for (const e of this.enemies) {
        if (!e.dead && !e.revealed && Math.hypot(e.x - x, e.z - z) <= def.radius) {
          e.revealed = true;
          this.pushFloat(e.x, 1.25, e.z, '协议暴露', '#f4c553', 0.95);
        }
      }
      this.rebuildRouting(true);
      this.spawnRing(x, 0.18, z, def.radius, def.accent, 0.85, 0.18);
      this.addLog(`投放「协议降级」于 (${x},${z})，范围链路退回旧协议 ${def.duration} 秒。`, 'warn');
      this.emit('item-downgrade', { x, z });
      return true;
    }

    if (itemId === 'restore') {
      const t = preview.tower;
      const heal = Math.round(t.maxHp * def.healRatio);
      t.hp = Math.min(t.maxHp, t.hp + heal);
      const hadEnc = t.encryptedTimer > 0;
      t.encryptedTimer = 0;
      this.spawnRing(t.x, this.getTile(t.x, t.z)?.type === 'platform' ? 0.82 : 0.35, t.z, 1.15, def.accent, 0.65, 0.15);
      this.spawnParticles(t.x, 0.9, t.z, def.accent, 14, 2.5, 0.10, 0.5);
      this.pushFloat(t.x, 1.5, t.z, `+${heal}${hadEnc ? ' 解密' : ''}`, '#5effbc', 1.15);
      this.addLog(`对【${TOWER_DEFS[t.type].name}】执行备份还原（+${heal} 生命${hadEnc ? '，已解密' : ''}）。`, 'ok');
      this.emit('item-restore', { tower: t, heal });
      return true;
    }
    return false;
  }

  startNextWave() {
    if (this.phase !== 'playing') return false;
    if (this.waveIndex + 1 >= this.map.waves.length) return false;
    if (this.waveState === 'prep' && this.waveIndex >= 0 && this.waveTimer > 0.5) {
      // Small early-call bonus
      const bonus = Math.round(this.waveTimer * 2);
      this.compute += bonus;
      this.stats.computeEarned += bonus;
      this.pushToast(`提前引流奖励 +${bonus} 算力`, 'ok', 2.2);
    }
    this.waveIndex++;
    const wave = this.map.waves[this.waveIndex];
    this.waveState = 'spawning';
    this.waveElapsed = 0;
    this.spawnQueue = [];
    for (const grp of wave.groups) {
      for (let i = 0; i < grp.count; i++) {
        this.spawnQueue.push({
          timeOffset: grp.delay + i * grp.interval,
          entry: grp.entry,
          type: grp.type,
        });
      }
    }
    this.spawnQueue.sort((a, b) => a.timeOffset - b.timeOffset);

    const level = wave.bossWave ? 'danger' : wave.floodPeak ? 'warn' : 'info';
    this.addLog(`第 ${wave.number}/${this.map.waves.length} 波开始：${wave.label}`, level);
    if (wave.floodPeak) {
      this.pushToast(`⚠ 洪峰警报：三入口并发高压涌入！`, 'danger', 4.0);
      this.emit('alarm');
    } else if (wave.bossWave) {
      this.pushToast(`⚠ 高危警报：${wave.label}！`, 'danger', 4.5);
      this.emit('boss-spawn');
    } else {
      this.emit('wave-start', { wave });
    }
    return true;
  }

  spawnEnemy(type, entryId, opts = {}) {
    const isBoss = type.startsWith('boss-');
    const bossId = isBoss ? type.replace('boss-', '') : null;
    const def = isBoss ? BOSS_DEFS[bossId] : ENEMY_DEFS[type];
    const entry = this.map.entries[entryId] || Object.values(this.map.entries)[0];
    const startX = opts.x ?? entry.x;
    const startZ = opts.z ?? entry.z;

    if (!this.seenEnemyTypes.has(type)) {
      this.seenEnemyTypes.add(type);
      if (!opts.silentIntro) {
        const label = isBoss ? `Boss 登场：${def.name}（${def.title}）` : `新威胁接入：${def.name}`;
        this.pushToast(label, isBoss ? 'danger' : 'warn', 3.5);
      }
    }

    const waveScale = isBoss ? 1.0 : 1 + Math.max(0, this.waveIndex) * 0.04;
    const hp = Math.round((opts.hp ?? def.hp * waveScale));

    const enemy = {
      id: this.nextId++,
      type,
      bossId,
      isBoss,
      name: def.name,
      entryId,
      x: startX,
      z: startZ,
      y: def.flying ? GAME_CONSTANTS.HOTSPOT_HEIGHT : 0,
      angle: 0,
      hp,
      maxHp: hp,
      shield: opts.shield ?? 0,
      speed: def.speed,
      flying: Boolean(def.flying),
      blockCost: def.blockCost ?? 1,
      damageTower: def.damageTower ?? 15,
      attackInterval: def.attackInterval ?? 1.1,
      attackCooldown: this.rng.range(0.1, 0.4),
      abilityCooldown: isBoss ? 4.2 : (type === 'packer' ? 2.5 : 0),
      coreDamage: def.coreDamage ?? 1,
      rewardCompute: def.rewardCompute ?? 12,
      rewardIntel: def.rewardIntel ?? 0,
      revealed: type !== 'trojan' && bossId !== 'zheying',
      isClone: Boolean(opts.isClone),
      clonedNodes: new Set(),
      blockedBy: null,
      detourTarget: null,
      detourGoalTile: null,
      slowFactor: 1.0,
      slowTimer: 0,
      vulnerableTimer: 0,
      snaredTimer: 0,
      silencedTimer: 0,
      hitFlash: 0,
      walkPhase: this.rng.range(0, Math.PI * 2),
      attackAnim: 0,
      bossPhase: 1,
      phase2Triggered: false,
      phase3Triggered: false,
      dead: false,
      reached: false,
      distanceToExit: 99,
      attackTargetId: null,
      attackTetherTimer: 0,
    };
    this.enemies.push(enemy);
    this.stats.peakEnemies = Math.max(this.stats.peakEnemies, this.enemies.length);
    return enemy;
  }

  /**
   * Used by choreographed demos or tests to destroy a node's isolator / tower deterministically.
   */
  shatterNode(x, z, reasonText = '节点防线被突破') {
    const k = tileKey(x, z);
    let broken = false;
    const tower = this.getTowerAt(x, z);
    if (tower) {
      tower.hp = 0;
      this.killTower(tower, reasonText);
      broken = true;
    }
    const iso = this.getIsolatorAt(x, z);
    if (iso) {
      iso.dead = true;
      this.nodeCooldowns[k] = GAME_CONSTANTS.NODE_REISOLATE_COOLDOWN;
      this.nodeHoldTimers[k] = 0;
      this.spawnRing(x, 0.25, z, 1.8, '#ff4d6d', 0.85, 0.2);
      this.spawnParticles(x, 0.5, z, '#ff778e', 20, 3.8, 0.12, 0.65);
      this.rebuildRouting(true);
      this.addLog(`${reasonText}：应急隔离器被击毁，节点恢复直通。`, 'danger');
      this.emit('bypass', { x, z, destroyed: true });
      broken = true;
    }
    return broken;
  }

  /**
   * Safe Boss terrain hazard placement (guaranteed NEVER to seal any entry or live ground enemy).
   */
  findSafeHazardTile(preferredCoords = [], kind = 'blackhole') {
    const candidates = [...preferredCoords];
    // Add forward link tiles along current entry routes as fallbacks
    for (const r of Object.values(this.routes)) {
      if (!r) continue;
      for (let i = Math.floor(r.path.length * 0.35); i < r.path.length - 1; i++) {
        candidates.push(r.path[i]);
      }
    }
    for (const c of candidates) {
      const tile = this.getTile(c.x, c.z);
      if (!tile || (tile.type !== 'link' && tile.type !== 'legacy')) continue;
      const k = tileKey(c.x, c.z);
      if (this.blackholeKeys.has(k) || this.lockdownKeys.has(k)) continue;
      if (this.getTowerAt(c.x, c.z)) continue;
      // Check enemy isn't directly standing on it
      if (this.enemies.some((e) => !e.dead && !e.flying && Math.hypot(e.x - c.x, e.z - c.z) < 0.72)) continue;
      const nextBh = new Set(this.blackholeKeys);
      const nextLd = new Set(this.lockdownKeys);
      if (kind === 'blackhole') nextBh.add(k);
      else nextLd.add(k);
      const res = evaluateRoutingChange(
        this.map,
        this.getRoutingState({ blackholeKeys: nextBh, lockdownKeys: nextLd }),
        this.routes,
        this.enemies.filter((e) => !e.dead && !e.flying && !e.reached),
      );
      if (res.valid) return c;
    }
    return null;
  }

  triggerBossBlackhole(preferredCoords = [], warningDur = 1.8, activeDur = 11.0) {
    const target = this.findSafeHazardTile(preferredCoords, 'blackhole');
    if (!target) return null;
    const bh = {
      id: this.nextId++,
      x: target.x,
      z: target.z,
      warning: warningDur,
      pending: true,
      remaining: activeDur,
      duration: activeDur,
    };
    this.blackholes.push(bh);
    this.pushToast(`⚠ 蜃楼预警：(${target.x},${target.z}) 即将形成伪路由黑洞！`, 'danger', 3.4);
    this.addLog(`伪路由预警：(${target.x},${target.z}) 即将截断通行。`, 'danger');
    this.emit('alarm');
    return bh;
  }

  triggerBossLockdown(preferredCoords = [], warningDur = 1.6, activeDur = 12.0) {
    const target = this.findSafeHazardTile(preferredCoords, 'lockdown');
    if (!target) return null;
    const ld = {
      id: this.nextId++,
      x: target.x,
      z: target.z,
      warning: warningDur,
      pending: true,
      remaining: activeDur,
      duration: activeDur,
    };
    this.lockdowns.push(ld);
    this.pushToast(`⚠ 蛰影预警：运维环段 (${target.x},${target.z}) 即将被锁死！`, 'danger', 3.5);
    this.addLog(`破坏预警：运维环段 (${target.x},${target.z}) 即将封锁改道。`, 'danger');
    this.emit('alarm');
    return ld;
  }

  damageTower(tower, rawDmg, sourceEnemy = null, opts = {}) {
    if (tower.dead) return;
    let dmg = rawDmg;
    tower.outOfCombatTimer = 0;
    tower.hitFlash = 0.22;

    if (tower.shield > 0) {
      const absorbed = Math.min(tower.shield, dmg);
      tower.shield -= absorbed;
      dmg -= absorbed;
      this.spawnParticles(tower.x, 0.72, tower.z, '#5ee7ff', 4, 1.8, 0.08, 0.3);
    }

    if (dmg > 0) {
      tower.hp -= dmg;
      if (!opts.noText && dmg >= 10) {
        this.pushFloat(tower.x, 1.15, tower.z, `-${Math.round(dmg)}`, '#ff6b7a', 0.88);
      }
    }

    // Tower passive reflection (Firewall Lv2 / Honeypot Mirror)
    if (sourceEnemy && !sourceEnemy.dead && !opts.isRanged) {
      const st = this.getTowerStats(tower);
      const ref = st.reflect || (tower.type === 'firewall' && tower.level === 2 ? 8 : 0);
      if (ref > 0) this.damageEnemy(sourceEnemy, ref, tower, false);
    } else if (sourceEnemy && !sourceEnemy.dead && tower.type === 'honeypot' && tower.branch === 'mirror') {
      this.damageEnemy(sourceEnemy, 16, tower, false);
    }

    if (opts.encryptDuration && !TOWER_DEFS[tower.type].immuneEncryption) {
      if (tower.encryptedTimer <= 0) {
        this.addLog(`【${TOWER_DEFS[tower.type].name}】遭勒索加密，暂停攻击/治疗！`, 'danger');
        this.emit('encrypt', { tower });
      }
      tower.encryptedTimer = Math.max(tower.encryptedTimer, opts.encryptDuration);
    }

    if (tower.hp <= 0) {
      this.killTower(tower, sourceEnemy ? `被【${sourceEnemy.name}】击毁` : '被敌方载荷摧毁');
    }
  }

  killTower(tower, reason = '已被摧毁') {
    if (tower.dead) return;
    tower.dead = true;
    tower.hp = 0;
    this.stats.towersLost++;
    this.screenShake = Math.max(this.screenShake, 0.35);

    const def = TOWER_DEFS[tower.type];
    const tile = this.getTile(tower.x, tower.z);
    for (const e of this.enemies) {
      if (e.blockedBy === tower.id) e.blockedBy = null;
    }

    this.spawnRing(tower.x, tile?.type === 'platform' ? 0.7 : 0.25, tower.z, 1.85, '#ff4560', 0.75, 0.18);
    this.spawnParticles(tower.x, 0.65, tower.z, '#ff687c', 22, 4.0, 0.13, 0.7);
    this.pushToast(`设备损毁：${def.name} (${tower.x},${tower.z}) ${reason}`, 'danger', 3.4);
    this.addLog(`设备损毁：【${def.name}】(${tower.x},${tower.z}) ${reason}（无算力返还）。`, 'danger');

    if (tower.isNodeIsolator) {
      const k = tileKey(tower.x, tower.z);
      this.nodeCooldowns[k] = GAME_CONSTANTS.NODE_REISOLATE_COOLDOWN;
      this.nodeHoldTimers[k] = 0;
      this.rebuildRouting(true);
      this.addLog(`节点【${tile?.label || k}】旁路直通，道路重新开放！`, 'warn');
      this.emit('bypass', { x: tower.x, z: tower.z, destroyed: true });
    } else {
      this.emit('tower-destroy', { tower });
    }
  }

  damageEnemy(enemy, rawDmg, sourceTower = null, isAoe = false, shieldMult = 1.0) {
    if (enemy.dead || enemy.reached) return;
    let dmg = rawDmg;
    if (enemy.vulnerableTimer > 0) dmg *= 1.2;
    if (enemy.bossId === 'zheying' && enemy.bossPhase === 2) dmg *= 0.7; // 提权 armor
    enemy.hitFlash = 0.16;

    if (enemy.shield > 0) {
      const sDmg = dmg * shieldMult;
      const absorbed = Math.min(enemy.shield, sDmg);
      enemy.shield -= absorbed;
      dmg = Math.max(0, (sDmg - absorbed) / shieldMult);
    }

    enemy.hp -= dmg;
    if (sourceTower && this.stats.damageByTower[sourceTower.id]) {
      this.stats.damageByTower[sourceTower.id].dmg += Math.round(rawDmg);
      sourceTower.totalDamage += Math.round(rawDmg);
    }

    if (enemy.hp <= 0) {
      enemy.dead = true;
      this.stats.kills++;
      this.stats.killsByType[enemy.type] = (this.stats.killsByType[enemy.type] || 0) + 1;
      if (sourceTower) sourceTower.kills++;

      // Unrevealed Trojan payload explosion on AoE kill!
      if (enemy.type === 'trojan' && !enemy.revealed && isAoe) {
        const boomDmg = ENEMY_DEFS.trojan.payloadDamage;
        this.spawnRing(enemy.x, 0.28, enemy.z, 2.0, '#ff8d2e', 0.65, 0.2);
        this.spawnParticles(enemy.x, 0.5, enemy.z, '#ffaa44', 18, 3.8, 0.12, 0.6);
        this.pushToast(`⚠ 未显形木马引爆载荷，波及附近友塔！`, 'danger', 2.8);
        this.addLog(`未显形木马在 (${Math.round(enemy.x)},${Math.round(enemy.z)}) 被击毁时引爆载荷。`, 'danger');
        for (const t of this.towers) {
          if (!t.dead && Math.hypot(t.x - enemy.x, t.z - enemy.z) <= 2.15) {
            this.damageTower(t, boomDmg, enemy, { isRanged: true });
          }
        }
      }

      const rc = enemy.rewardCompute;
      const ri = enemy.rewardIntel;
      this.compute += rc;
      this.stats.computeEarned += rc;
      if (ri > 0) {
        this.intel += ri;
        this.stats.intelEarned += ri;
        this.pushFloat(enemy.x, enemy.y + 1.05, enemy.z, `+${rc} / +${ri}情报`, '#ffd26b', 0.92);
      } else if (enemy.isBoss) {
        this.pushFloat(enemy.x, enemy.y + 1.8, enemy.z, `击破 ${enemy.name}!`, '#5effbc', 1.4);
      }

      const col = enemy.isBoss ? BOSS_DEFS[enemy.bossId].color : ENEMY_DEFS[enemy.type].color;
      this.spawnParticles(enemy.x, enemy.y + 0.4, enemy.z, col, enemy.isBoss ? 36 : 10, enemy.isBoss ? 5.2 : 2.8, enemy.isBoss ? 0.15 : 0.09, enemy.isBoss ? 1.0 : 0.5);
      if (enemy.isBoss) {
        this.screenShake = Math.max(this.screenShake, 0.55);
        this.spawnRing(enemy.x, 0.35, enemy.z, 3.6, col, 1.0, 0.24);
        this.addLog(`高危威胁【${enemy.name}】已被清除！`, 'ok');
      }
      this.emit('enemy-kill', { enemy });
    }
  }

  /**
   * Advance simulation by dt seconds (raw sim seconds, already scaled by speed).
   */
  step(dt) {
    if (this.phase !== 'playing' || dt <= 0) {
      this.updateFx(dt);
      return;
    }

    this.time += dt;
    this.routeFlashTimer = Math.max(0, this.routeFlashTimer - dt);
    this.screenShake = Math.max(0, this.screenShake - dt * 1.4);

    // Passive compute trickle
    this.computeTrickleAccum += dt;
    if (this.computeTrickleAccum >= 1.25) {
      this.computeTrickleAccum -= 1.25;
      this.compute += 2;
      this.stats.computeEarned += 2;
    }

    // Item cooldowns
    for (const key of Object.keys(this.itemCooldowns)) {
      if (this.itemCooldowns[key] > 0) this.itemCooldowns[key] = Math.max(0, this.itemCooldowns[key] - dt);
    }

    // Node re-isolation cooldowns
    for (const [k, cd] of Object.entries(this.nodeCooldowns)) {
      if (cd > 0) {
        this.nodeCooldowns[k] = Math.max(0, cd - dt);
      }
    }

    // Update temporary terrain objects (isolators, downgrades, blackholes, lockdowns)
    let terrainDirty = false;
    for (const iso of this.isolators) {
      if (iso.dead) continue;
      iso.hitFlash = Math.max(0, iso.hitFlash - dt);
      iso.remaining -= dt;
      if (iso.remaining <= 0) {
        iso.dead = true;
        this.nodeCooldowns[tileKey(iso.x, iso.z)] = GAME_CONSTANTS.NODE_REISOLATE_COOLDOWN;
        terrainDirty = true;
        this.addLog(`应急隔离器 (${iso.x},${iso.z}) 有效期届满，节点恢复直通。`, 'info');
      }
    }
    this.isolators = this.isolators.filter((i) => !i.dead);

    for (const d of this.downgrades) {
      d.remaining -= dt;
      if (d.remaining <= 0) {
        terrainDirty = true;
        this.addLog(`协议降级区域 (${d.x},${d.z}) 已恢复标准协议。`, 'info');
      }
    }
    this.downgrades = this.downgrades.filter((d) => d.remaining > 0);

    for (const b of this.blackholes) {
      if (b.pending) {
        b.warning -= dt;
        if (b.warning <= 0) {
          b.pending = false;
          terrainDirty = true;
          this.spawnRing(b.x, 0.25, b.z, 1.5, '#a855ff', 0.75, 0.18);
          this.addLog(`伪路由黑洞在 (${b.x},${b.z}) 成型，链路临时中断！`, 'danger');
        }
      } else {
        b.remaining -= dt;
        if (b.remaining <= 0) {
          terrainDirty = true;
          this.addLog(`伪路由黑洞 (${b.x},${b.z}) 消散，通路恢复。`, 'info');
        }
      }
    }
    this.blackholes = this.blackholes.filter((b) => b.pending || b.remaining > 0);

    for (const l of this.lockdowns) {
      if (l.pending) {
        l.warning -= dt;
        if (l.warning <= 0) {
          l.pending = false;
          terrainDirty = true;
          this.spawnRing(l.x, 0.25, l.z, 1.6, '#ff3556', 0.75, 0.18);
          this.addLog(`运维环段 (${l.x},${l.z}) 已被蛰影锁死，流量重新收敛！`, 'danger');
        }
      } else {
        l.remaining -= dt;
        if (l.remaining <= 0) {
          terrainDirty = true;
          this.addLog(`运维环段 (${l.x},${l.z}) 锁定解除。`, 'info');
        }
      }
    }
    this.lockdowns = this.lockdowns.filter((l) => l.pending || l.remaining > 0);

    if (terrainDirty) this.rebuildRouting(true);

    // Update waves
    this.updateWaves(dt);

    // Hold-node Intel income during active combat
    const inCombat = this.enemies.some((e) => !e.dead && !e.reached);
    if (inCombat) {
      for (const t of this.towers) {
        if (t.dead || !t.isNodeIsolator) continue;
        const k = tileKey(t.x, t.z);
        // Only towers (not Emergency Isolators) generate hold intel
        this.nodeHoldTimers[k] = (this.nodeHoldTimers[k] || 0) + dt;
        const interval = GAME_CONSTANTS.NODE_HOLD_INTEL_INTERVAL;
        if (this.nodeHoldTimers[k] >= interval) {
          this.nodeHoldTimers[k] -= interval;
          const st = this.getTowerStats(t);
          const amt = st.intelBonus ?? GAME_CONSTANTS.NODE_HOLD_INTEL_AMOUNT;
          this.intel += amt;
          this.stats.intelEarned += amt;
          this.pushFloat(t.x, 1.35, t.z, `+${amt} 情报`, '#ffd26b', 0.92);
        }
      }
    }

    // Update enemies (movement, abilities, attacks)
    this.updateEnemies(dt);

    // Update towers (detection, blocking count, attack, heal)
    this.updateTowers(dt);

    // Clean dead entities
    this.enemies = this.enemies.filter((e) => !e.dead && !e.reached);
    this.towers = this.towers.filter((t) => !t.dead);

    // Update FX
    this.updateFx(dt);

    // Victory / defeat check
    if (this.coreHp <= 0) {
      this.coreHp = 0;
      this.phase = 'defeat';
      this.addLog('中枢完整度归零，汐域防线失守！', 'danger');
      this.emit('defeat');
    } else if (this.waveState === 'done' && this.enemies.length === 0) {
      this.phase = 'victory';
      this.addLog(`全部 ${this.map.waves.length} 波威胁已清除，中枢恢复稳态。`, 'ok');
      this.emit('victory');
    }
  }

  updateWaves(dt) {
    if (this.waveState === 'prep') {
      this.waveTimer -= dt;
      if (this.waveTimer <= 0) {
        this.startNextWave();
      }
      return;
    }

    if (this.waveState === 'spawning') {
      this.waveElapsed += dt;
      while (this.spawnQueue.length > 0 && this.spawnQueue[0].timeOffset <= this.waveElapsed) {
        const item = this.spawnQueue.shift();
        this.spawnEnemy(item.type, item.entry);
      }
      if (this.spawnQueue.length === 0) {
        this.waveState = 'clearing';
      }
      return;
    }

    if (this.waveState === 'clearing') {
      if (this.enemies.filter((e) => !e.dead && !e.reached).length === 0) {
        const wave = this.map.waves[this.waveIndex];
        this.compute += wave.bonusCompute;
        this.intel += wave.bonusIntel;
        this.stats.computeEarned += wave.bonusCompute;
        this.stats.intelEarned += wave.bonusIntel;
        this.addLog(`第 ${wave.number} 波已击退：+${wave.bonusCompute} 算力，+${wave.bonusIntel} 情报。`, 'ok');
        this.emit('wave-clear', { wave });

        if (this.waveIndex + 1 >= this.map.waves.length) {
          this.waveState = 'done';
        } else {
          this.waveState = 'prep';
          this.waveTimer = this.map.waves[this.waveIndex + 1].prepTime ?? 7.5;
        }
      }
    }
  }

  updateEnemies(dt) {
    // First compute current block capacities for towers
    const blockUsage = new Map();
    for (const e of this.enemies) {
      if (e.dead || e.reached || e.flying) continue;
      if (e.blockedBy) {
        const t = this.towers.find((tw) => tw.id === e.blockedBy && !tw.dead);
        if (!t || Math.hypot(e.x - t.x, e.z - t.z) > 1.38) {
          e.blockedBy = null;
        } else {
          blockUsage.set(t.id, (blockUsage.get(t.id) || 0) + e.blockCost);
        }
      }
    }

    for (const t of this.towers) {
      t.blockedCount = blockUsage.get(t.id) || 0;
    }

    for (const e of this.enemies) {
      if (e.dead || e.reached) continue;
      e.hitFlash = Math.max(0, e.hitFlash - dt);
      e.attackAnim = Math.max(0, e.attackAnim - dt * 3.0);
      e.attackTetherTimer = Math.max(0, e.attackTetherTimer - dt);
      e.slowTimer = Math.max(0, e.slowTimer - dt);
      if (e.slowTimer <= 0) e.slowFactor = 1.0;
      e.vulnerableTimer = Math.max(0, e.vulnerableTimer - dt);
      e.snaredTimer = Math.max(0, e.snaredTimer - dt);
      e.silencedTimer = Math.max(0, e.silencedTimer - dt);
      e.attackCooldown = Math.max(0, e.attackCooldown - dt);

      const gx = Math.max(0, Math.min(this.map.width - 1, Math.round(e.x)));
      const gz = Math.max(0, Math.min(this.map.height - 1, Math.round(e.z)));
      const curTile = this.getTile(gx, gz);
      const onLegacy = curTile && (curTile.type === 'legacy' || this.downgradedKeys.has(tileKey(gx, gz)));

      // Legacy protocol effects: slow & reveal!
      if (!e.flying && onLegacy) {
        e.slowFactor = Math.min(e.slowFactor, GAME_CONSTANTS.LEGACY_SPEED_MULT);
        e.slowTimer = Math.max(e.slowTimer, 0.25);
        if (!e.revealed) {
          e.revealed = true;
          this.pushFloat(e.x, 1.25, e.z, '旧链路显形', '#ffd166', 0.9);
        }
      }

      // Boss phase updates & skills
      if (e.isBoss && e.silencedTimer <= 0) {
        this.updateBossBehavior(e, dt);
      }

      // Flying Hotspot movement
      if (e.flying) {
        const ex = getNearestExit(this.map, e.x, e.z);
        const dx = ex.x - e.x;
        const dz = ex.z - e.z;
        const dist = Math.hypot(dx, dz);
        e.distanceToExit = dist;
        if (dist < 0.36) {
          this.enemyReachExit(e, ex);
          continue;
        }
        const spd = e.speed * e.slowFactor;
        e.x += (dx / dist) * spd * dt;
        e.z += (dz / dist) * spd * dt;
        e.angle = Math.atan2(dz, dx);
        e.walkPhase += dt * spd * 4.5;
        continue;
      }

      // Check Worm clone when crossing a passthrough node for the first time
      if (e.type === 'worm' && !e.isClone && e.silencedTimer <= 0 && curTile && curTile.type === 'node') {
        const nk = tileKey(gx, gz);
        if (!this.isolatedKeys.has(nk) && !e.clonedNodes.has(nk) && e.clonedNodes.size === 0) {
          e.clonedNodes.add(nk);
          const clone = this.spawnEnemy('worm', e.entryId, {
            x: e.x + this.rng.range(-0.18, 0.18),
            z: e.z + this.rng.range(-0.18, 0.18),
            hp: Math.round(e.maxHp * 0.72),
            isClone: true,
            silentIntro: true,
          });
          this.spawnRing(e.x, 0.22, e.z, 0.75, '#ff7755', 0.45, 0.10);
          this.pushFloat(clone.x, 1.0, clone.z, '复制!', '#ff8566', 0.85);
          this.emit('worm-clone', { enemy: e });
        }
      }

      // Packer shield aura
      if (e.type === 'packer' && e.silencedTimer <= 0) {
        e.abilityCooldown -= dt;
        if (e.abilityCooldown <= 0) {
          e.abilityCooldown = ENEMY_DEFS.packer.shieldInterval;
          let shielded = 0;
          for (const ally of this.enemies) {
            if (ally.dead || ally.reached) continue;
            if (Math.hypot(ally.x - e.x, ally.z - e.z) <= ENEMY_DEFS.packer.shieldRadius) {
              ally.shield = Math.max(ally.shield, ENEMY_DEFS.packer.shieldAmount);
              shielded++;
            }
          }
          if (shielded > 0) {
            this.spawnRing(e.x, 0.35, e.z, ENEMY_DEFS.packer.shieldRadius, '#66b8ff', 0.6, 0.12);
          }
        }
      }

      // Ransom ranged attack on towers (prioritizes Honeypot!)
      if (e.type === 'ransom' && e.silencedTimer <= 0 && e.attackCooldown <= 0) {
        const range = ENEMY_DEFS.ransom.attackRange;
        let target = null;
        let bestScore = -Infinity;
        for (const t of this.towers) {
          if (t.dead) continue;
          const d = Math.hypot(t.x - e.x, t.z - e.z);
          if (d <= range) {
            // Honeypot priority bonus
            const score = (t.type === 'honeypot' ? 100 : 0) + (t.branch === 'mirror' ? 25 : 0) - d;
            if (score > bestScore) {
              bestScore = score;
              target = t;
            }
          }
        }
        if (target) {
          e.attackCooldown = ENEMY_DEFS.ransom.attackInterval;
          e.attackAnim = 1.0;
          e.attackTargetId = target.id;
          e.attackTetherTimer = 0.4;
          const ty = this.getTile(target.x, target.z)?.type === 'platform' ? 0.92 : 0.45;
          this.spawnBeam(e.x, 0.72, e.z, target.x, ty, target.z, '#d066ff', 0.28, 0.08);
          this.damageTower(target, ENEMY_DEFS.ransom.damageTower, e, {
            isRanged: true,
            encryptDuration: ENEMY_DEFS.ransom.encryptDuration,
          });
          this.emit('ransom-fire', { enemy: e, tower: target });
        }
      }

      // Acquire blocking tower (Firewall or Honeypot on link, or Firewall on adjacent node)
      if (!e.blockedBy && e.snaredTimer <= 0) {
        for (const t of this.towers) {
          if (t.dead) continue;
          const st = this.getTowerStats(t);
          if (!st.block || st.block <= 0) continue;
          const used = blockUsage.get(t.id) || 0;
          if (used + e.blockCost > st.block) continue;
          const d = Math.hypot(t.x - e.x, t.z - e.z);
          const triggerDist = t.isNodeIsolator ? 1.24 : 0.68;
          if (d <= triggerDist) {
            e.blockedBy = t.id;
            blockUsage.set(t.id, used + e.blockCost);
            t.blockedCount = used + e.blockCost;
            if (!e.revealed) {
              e.revealed = true;
              this.pushFloat(e.x, 1.25, e.z, '拦截显形', '#ffd166', 0.9);
            }
            break;
          }
        }
      }

      // If blocked, engage blocker in melee!
      if (e.blockedBy) {
        const blocker = this.towers.find((t) => t.id === e.blockedBy && !t.dead);
        if (blocker) {
          e.angle = Math.atan2(blocker.z - e.z, blocker.x - e.x);
          e.distanceToExit = Number.isFinite(this.field.dist[gz]?.[gx]) ? this.field.dist[gz][gx] : 99;
          if (e.attackCooldown <= 0) {
            e.attackCooldown = e.attackInterval;
            e.attackAnim = 1.0;
            this.damageTower(blocker, e.damageTower, e, { isRanged: false });
            this.spawnParticles(blocker.x, 0.45, blocker.z, '#ff5b6e', 4, 2.0, 0.08, 0.3);
            this.emit('enemy-melee', { enemy: e, tower: blocker });
          }
          continue;
        }
        e.blockedBy = null;
      }

      // Flood detour logic: attack nearby isolated nodes!
      if (e.type === 'flood' && e.snaredTimer <= 0) {
        if (!e.detourTarget) {
          let bestIso = null;
          let bestDist = ENEMY_DEFS.flood.detourRadius;
          for (const key of this.isolatedKeys) {
            const [ix, iz] = key.split(',').map(Number);
            const d = Math.hypot(ix - e.x, iz - e.z);
            if (d <= bestDist) {
              // Pick closest passable neighbor tile
              let goal = null;
              let gd = Infinity;
              for (const [dx, dz] of ORTHO) {
                const nx = ix + dx;
                const nz = iz + dz;
                if (nx >= 0 && nx < this.map.width && nz >= 0 && nz < this.map.height &&
                  Number.isFinite(this.field.dist[nz][nx])) {
                  const nd = Math.hypot(nx - e.x, nz - e.z);
                  if (nd < gd) {
                    gd = nd;
                    goal = { x: nx, z: nz };
                  }
                }
              }
              if (goal) {
                bestDist = d;
                bestIso = { x: ix, z: iz };
                e.detourGoalTile = goal;
              }
            }
          }
          e.detourTarget = bestIso;
        }

        if (e.detourTarget) {
          const tx = e.detourTarget.x;
          const tz = e.detourTarget.z;
          const targetTower = this.getTowerAt(tx, tz);
          const targetIso = this.getIsolatorAt(tx, tz);
          if (!targetTower && !targetIso) {
            e.detourTarget = null;
            e.detourGoalTile = null;
          } else {
            const dNode = Math.hypot(tx - e.x, tz - e.z);
            if (dNode <= 1.18) {
              // Slam isolated node!
              e.angle = Math.atan2(tz - e.z, tx - e.x);
              e.distanceToExit = Number.isFinite(this.field.dist[gz]?.[gx]) ? this.field.dist[gz][gx] : 99;
              if (e.attackCooldown <= 0) {
                e.attackCooldown = e.attackInterval;
                e.attackAnim = 1.0;
                this.spawnRing(tx, 0.25, tz, 1.05, '#ff3b7c', 0.45, 0.14);
                if (targetTower) {
                  this.damageTower(targetTower, e.damageTower, e, { isRanged: false });
                } else if (targetIso) {
                  targetIso.hp -= e.damageTower;
                  targetIso.hitFlash = 0.22;
                  this.pushFloat(tx, 1.2, tz, `-${e.damageTower}`, '#ff6b85', 0.9);
                  if (targetIso.hp <= 0) {
                    this.shatterNode(tx, tz, '隔离器遭洪泛团冲毁');
                  }
                }
                this.emit('flood-slam', { x: tx, z: tz });
              }
              continue;
            }
            // Move smoothly toward the passable side of the isolated node
            const goal = e.detourGoalTile;
            const gdx = goal.x - e.x;
            const gdz = goal.z - e.z;
            const gd = Math.hypot(gdx, gdz);
            if (gd > 0.08) {
              const spd = e.speed * e.slowFactor;
              e.x += (gdx / gd) * Math.min(gd, spd * dt);
              e.z += (gdz / gd) * Math.min(gd, spd * dt);
              e.angle = Math.atan2(gdz, gdx);
              e.walkPhase += dt * spd * 4.2;
              continue;
            }
          }
        }
      }

      // Snared -> can't move (minor tick damage handled in tower skill or here)
      if (e.snaredTimer > 0) {
        e.distanceToExit = Number.isFinite(this.field.dist[gz]?.[gx]) ? this.field.dist[gz][gx] : 99;
        continue;
      }

      // Follow flow-field smoothly!
      const exitTile = this.map.tiles[gz][gx];
      if (exitTile && exitTile.type === 'exit' && Math.hypot(gx - e.x, gz - e.z) < 0.42) {
        this.enemyReachExit(e, this.map.exits[exitTile.id]);
        continue;
      }

      let nxt = this.field.nextTile[gz]?.[gx];
      if (!nxt) {
        // Fallback: seek nearest finite neighbor
        let best = null;
        let bestD = Infinity;
        for (const [dx, dz] of ORTHO) {
          const nx = gx + dx;
          const nz = gz + dz;
          if (nx >= 0 && nx < this.map.width && nz >= 0 && nz < this.map.height) {
            const fd = this.field.dist[nz][nx];
            if (Number.isFinite(fd) && fd < bestD) {
              bestD = fd;
              best = { x: nx, z: nz };
            }
          }
        }
        nxt = best;
      }

      if (nxt) {
        const dx = nxt.x - e.x;
        const dz = nxt.z - e.z;
        const dist = Math.hypot(dx, dz);
        e.distanceToExit = (this.field.dist[gz]?.[gx] ?? 0) + dist;
        if (dist > 0.001) {
          const spd = e.speed * e.slowFactor;
          const stepDist = Math.min(dist, spd * dt);
          e.x += (dx / dist) * stepDist;
          e.z += (dz / dist) * stepDist;
          // Smooth turn angle
          const targetAng = Math.atan2(dz, dx);
          let da = targetAng - e.angle;
          while (da > Math.PI) da -= Math.PI * 2;
          while (da < -Math.PI) da += Math.PI * 2;
          e.angle += da * Math.min(1, dt * 11.0);
          e.walkPhase += dt * spd * 5.0;
        }
      }
    }
  }

  updateBossBehavior(e, dt) {
    const ratio = e.hp / e.maxHp;
    e.abilityCooldown -= dt;

    if (e.bossId === 'wankui') {
      // Phase 2: 增殖潮
      if (ratio < 0.5 && !e.phase2Triggered) {
        e.phase2Triggered = true;
        e.bossPhase = 2;
        this.pushToast('⚠ 万傀进入阶段 II「增殖潮」：释放伴生蠕虫群！', 'danger', 3.6);
        this.addLog('万傀生命低于 50%，释放大量伴生蠕虫！', 'danger');
        this.spawnRing(e.x, 0.3, e.z, 2.6, '#ff4266', 0.85, 0.22);
        for (let i = 0; i < 4; i++) {
          this.spawnEnemy('worm', e.entryId, {
            x: e.x + Math.cos(i * 1.57) * 0.45,
            z: e.z + Math.sin(i * 1.57) * 0.45,
            isClone: true,
            silentIntro: true,
          });
        }
        this.emit('boss-phase', { boss: e });
      }
      // 洪峰 slam on isolated node
      if (e.abilityCooldown <= 0) {
        e.abilityCooldown = 7.5;
        let targetTower = null;
        let targetIso = null;
        for (const key of this.isolatedKeys) {
          const [ix, iz] = key.split(',').map(Number);
          const t = this.getTowerAt(ix, iz);
          const iso = this.getIsolatorAt(ix, iz);
          if (t) { targetTower = t; break; }
          if (iso) { targetIso = iso; break; }
        }
        if (targetTower) {
          this.spawnRing(targetTower.x, 0.3, targetTower.z, 2.0, '#ff3556', 0.85, 0.22);
          this.spawnBeam(e.x, 1.5, e.z, targetTower.x, 0.65, targetTower.z, '#ff3b5c', 0.42, 0.16);
          this.damageTower(targetTower, 165, e, { isRanged: true });
          this.screenShake = Math.max(this.screenShake, 0.3);
          this.addLog(`万傀发动「洪峰」重击节点 (${targetTower.x},${targetTower.z})！`, 'danger');
        } else if (targetIso) {
          this.shatterNode(targetIso.x, targetIso.z, '万傀「洪峰」震碎隔离器');
        } else {
          const anyTower = this.towers.find((t) => !t.dead);
          if (anyTower) {
            this.spawnBeam(e.x, 1.5, e.z, anyTower.x, 0.65, anyTower.z, '#ff3b5c', 0.38, 0.14);
            this.damageTower(anyTower, 120, e, { isRanged: true });
          }
        }
      }
    } else if (e.bossId === 'shenlou') {
      if (ratio < 0.5 && !e.phase2Triggered) {
        e.phase2Triggered = true;
        e.bossPhase = 2;
        this.pushToast('⚠ 蜃楼进入阶段 II「路由风暴」：削弱友塔护盾！', 'danger', 3.6);
        this.addLog('蜃楼发动「路由风暴」，击碎周围设备护盾。', 'danger');
        this.spawnRing(e.x, 0.6, e.z, 4.5, '#a855ff', 0.95, 0.24);
        for (const t of this.towers) {
          if (!t.dead && Math.hypot(t.x - e.x, t.z - e.z) <= 4.5) {
            t.shield = Math.max(0, t.shield - 180);
            this.damageTower(t, 45, e, { isRanged: true });
          }
        }
        e.speed = BOSS_DEFS.shenlou.speed * 1.25;
        this.emit('boss-phase', { boss: e });
      }
      if (e.abilityCooldown <= 0) {
        e.abilityCooldown = 11.0;
        this.triggerBossBlackhole([], 1.9, 10.5);
      }
    } else if (e.bossId === 'zheying') {
      if (ratio < 0.66 && !e.phase2Triggered) {
        e.phase2Triggered = true;
        e.bossPhase = 2;
        e.revealed = true;
        this.pushToast('⚠ 蛰影进入阶段 II「提权」：展开重甲并释放木马！', 'danger', 3.8);
        this.addLog('蛰影进入「提权」阶段：护甲强化并释放伪装木马。', 'danger');
        this.spawnRing(e.x, 0.4, e.z, 2.8, '#ff7d3b', 0.9, 0.22);
        for (let i = 0; i < 2; i++) {
          this.spawnEnemy('trojan', e.entryId, {
            x: e.x + (i === 0 ? -0.35 : 0.35),
            z: e.z + (i === 0 ? 0.25 : -0.25),
            silentIntro: true,
          });
        }
        this.emit('boss-phase', { boss: e });
      }
      if (ratio < 0.33 && !e.phase3Triggered) {
        e.phase3Triggered = true;
        e.bossPhase = 3;
        this.pushToast('⚠ 蛰影进入阶段 III「破坏」：强行锁死运维环段！', 'danger', 4.0);
        this.addLog('蛰影进入「破坏」阶段，正在锁死前方运维环！', 'danger');
        this.triggerBossLockdown([{ x: 6, z: 2 }, { x: 7, z: 2 }, { x: 8, z: 2 }, { x: 6, z: 6 }], 1.6, 12.0);
        this.emit('boss-phase', { boss: e });
      }
      if (e.abilityCooldown <= 0) {
        e.abilityCooldown = 9.0;
        if (e.bossPhase === 1 && !e.revealed) {
          this.spawnRing(e.x, 0.35, e.z, 1.8, '#a04dff', 0.65, 0.14);
        } else if (e.bossPhase >= 2) {
          const t = this.towers.find((tw) => !tw.dead && Math.hypot(tw.x - e.x, tw.z - e.z) <= 3.2);
          if (t) {
            this.spawnBeam(e.x, 1.1, e.z, t.x, 0.7, t.z, '#ff2b52', 0.32, 0.11);
            this.damageTower(t, 75, e, { isRanged: true });
          }
        }
      }
    }
  }

  enemyReachExit(enemy, exitObj) {
    if (enemy.reached || enemy.dead) return;
    enemy.reached = true;
    this.coreHp = Math.max(0, this.coreHp - enemy.coreDamage);
    this.stats.breaches++;
    this.screenShake = Math.max(this.screenShake, 0.32);
    this.spawnRing(exitObj.x, 0.4, exitObj.z, 1.75, '#ff3556', 0.7, 0.18);
    this.pushFloat(exitObj.x, 1.6, exitObj.z, `-${enemy.coreDamage} 完整度`, '#ff4f69', 1.2);
    this.addLog(`告警：【${enemy.name}】突破至【${exitObj.label}】，中枢完整度 -${enemy.coreDamage}！`, 'danger');
    this.emit('breach', { enemy, exit: exitObj });
  }

  updateTowers(dt) {
    for (const t of this.towers) {
      if (t.dead) continue;
      t.hitFlash = Math.max(0, t.hitFlash - dt);
      t.recoil = Math.max(0, t.recoil - dt * 5.5);
      t.buildAnim = Math.min(1, t.buildAnim + dt * 3.8);
      t.outOfCombatTimer += dt;
      t.attackCooldown = Math.max(0, t.attackCooldown - dt);
      t.skillCooldown = Math.max(0, t.skillCooldown - dt);

      const st = this.getTowerStats(t);

      // Gate Lv2 self-regen out of combat
      if (t.type === 'gate' && st.selfRegen && t.outOfCombatTimer > 4.5 && t.hp < t.maxHp) {
        t.hp = Math.min(t.maxHp, t.hp + st.selfRegen * dt);
      }

      // Encrypted towers pause attack/heal/skill (blocking & isolation remain active!)
      if (t.encryptedTimer > 0) {
        t.encryptedTimer = Math.max(0, t.encryptedTimer - dt);
        continue;
      }

      // Sandbox passive detection (always runs even between blasts)
      if (t.type === 'sandbox') {
        for (const e of this.enemies) {
          if (e.dead || e.reached || e.revealed) continue;
          if (Math.hypot(e.x - t.x, e.z - t.z) <= st.detectRadius) {
            e.revealed = true;
            this.pushFloat(e.x, e.y + 1.35, e.z, '沙箱显形', '#ffd166', 0.92);
            this.spawnBeam(t.x, 1.05, t.z, e.x, e.y + 0.45, e.z, '#ffb347', 0.25, 0.05);
          }
        }
      }

      if (t.attackCooldown > 0) continue;

      // Repair Process: heal lowest HP% damaged ally towers in range
      if (t.type === 'repair') {
        const damaged = this.towers
          .filter((a) => !a.dead && a.id !== t.id && a.hp < a.maxHp && Math.hypot(a.x - t.x, a.z - t.z) <= st.range)
          .sort((a, b) => (a.hp / a.maxHp) - (b.hp / b.maxHp));
        if (damaged.length > 0) {
          t.attackCooldown = st.attackInterval;
          const picks = damaged.slice(0, st.healTargets);
          for (const ally of picks) {
            const healAmt = Math.min(ally.maxHp - ally.hp, st.healAmount);
            ally.hp += healAmt;
            t.totalHeals += Math.round(healAmt);
            if (this.stats.damageByTower[t.id]) this.stats.damageByTower[t.id].heals += Math.round(healAmt);
            const ay = this.getTile(ally.x, ally.z)?.type === 'platform' ? 0.95 : 0.48;
            this.spawnBeam(t.x, 1.08, t.z, ally.x, ay, ally.z, '#42e39a', 0.36, 0.08);
            this.spawnParticles(ally.x, ay + 0.2, ally.z, '#52ffc1', 3, 1.2, 0.07, 0.35);
            t.aimAngle = Math.atan2(ally.z - t.z, ally.x - t.x);
          }
          this.emit('repair-heal', { tower: t });
        }
        continue;
      }

      if (t.type === 'gate') continue;

      // Sandbox AoE blast (ground only)
      if (t.type === 'sandbox') {
        const targets = this.enemies.filter(
          (e) => !e.dead && !e.reached && !e.flying && Math.hypot(e.x - t.x, e.z - t.z) <= st.range,
        );
        if (targets.length > 0) {
          t.attackCooldown = st.attackInterval;
          t.recoil = 0.8;
          this.spawnRing(t.x, 0.3, t.z, st.range, '#ff9c3d', 0.48, 0.14);
          for (const e of targets) {
            this.damageEnemy(e, st.damage, t, true);
            if (st.applyVulnerable) e.vulnerableTimer = Math.max(e.vulnerableTimer, 4.0);
          }
          this.emit('sandbox-blast', { tower: t });
        }
        continue;
      }

      // Interceptor directional single-target (or piercing!) — hits air & ground, skips unrevealed!
      if (t.type === 'interceptor') {
        const candidates = this.enemies
          .filter((e) => !e.dead && !e.reached && e.revealed &&
            isInDirectionalZone(e.x, e.z, t.x, t.z, t.facing, st.rangeForward, st.rangeSide))
          .sort((a, b) => a.distanceToExit - b.distanceToExit);

        if (candidates.length > 0) {
          const primary = candidates[0];
          t.attackCooldown = st.attackInterval;
          t.recoil = 1.0;
          t.aimAngle = Math.atan2(primary.z - t.z, primary.x - t.x);
          const dmgMultAir = primary.flying && st.antiAirMult ? st.antiAirMult : 1.0;

          if (t.branch === 'pierce') {
            const beamLen = st.rangeForward + 0.4;
            const fv = FACING_VECS[t.facing];
            const dx = primary.x - t.x;
            const dz = primary.z - t.z;
            const dn = Math.hypot(dx, dz) || 1;
            const ux = dx / dn;
            const uz = dz / dn;
            const endX = t.x + ux * beamLen;
            const endZ = t.z + uz * beamLen;
            this.spawnBeam(t.x, 1.08, t.z, endX, primary.y + 0.45, endZ, '#ffd76a', 0.24, 0.12);
            let hits = 0;
            for (const e of candidates) {
              if (hits >= st.pierceCount) break;
              const px = e.x - t.x;
              const pz = e.z - t.z;
              const proj = px * ux + pz * uz;
              const perp = Math.abs(px * -uz + pz * ux);
              if (proj >= 0 && proj <= beamLen + 0.4 && perp <= 0.72) {
                this.damageEnemy(e, st.damage * (e.flying && st.antiAirMult ? st.antiAirMult : 1), t, false, st.shieldMult ?? 1.75);
                hits++;
              }
            }
            this.emit('interceptor-rail', { tower: t });
          } else {
            this.spawnBeam(t.x, 1.08, t.z, primary.x, primary.y + 0.42, primary.z,
              t.branch === 'suppress' ? '#5ef2ff' : '#40d9ff', 0.15, t.branch === 'suppress' ? 0.06 : 0.08);
            this.damageEnemy(primary, st.damage * dmgMultAir, t, false);
            if (st.slowFactor) {
              primary.slowFactor = Math.min(primary.slowFactor, st.slowFactor);
              primary.slowTimer = Math.max(primary.slowTimer, st.slowDuration ?? 2.0);
            }
            this.emit('interceptor-shot', { tower: t, branch: t.branch });
          }
          this.spawnParticles(primary.x, primary.y + 0.42, primary.z, '#7ceaff', 4, 2.0, 0.07, 0.26);
        }
        continue;
      }

      // Firewall / Honeypot melee retaliation against blocked or adjacent enemies
      if (t.type === 'firewall' || t.type === 'honeypot') {
        const range = t.isNodeIsolator ? 1.38 : 1.05;
        const target = this.enemies
          .filter((e) => !e.dead && !e.reached && !e.flying &&
            (e.blockedBy === t.id || Math.hypot(e.x - t.x, e.z - t.z) <= range))
          .sort((a, b) => (a.blockedBy === t.id ? -1 : 0) - (b.blockedBy === t.id ? -1 : 0) || a.distanceToExit - b.distanceToExit)[0];
        if (target) {
          t.attackCooldown = st.attackInterval;
          t.recoil = 0.7;
          t.aimAngle = Math.atan2(target.z - t.z, target.x - t.x);
          this.spawnBeam(t.x, 0.56, t.z, target.x, 0.38, target.z, t.type === 'firewall' ? '#3ee0d0' : '#ffbf3b', 0.14, 0.06);
          this.damageEnemy(target, st.damage, t, false);
          this.emit('firewall-hit', { tower: t });
        }
      }
    }
  }

  updateFx(dt) {
    for (const r of this.rings) r.age += dt;
    this.rings = this.rings.filter((r) => r.age < r.duration);

    for (const b of this.beams) b.age += dt;
    this.beams = this.beams.filter((b) => b.age < b.duration);

    for (const p of this.particles) {
      p.age += dt;
      p.vy -= 7.2 * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.05, p.y + p.vy * dt);
      p.z += p.vz * dt;
    }
    this.particles = this.particles.filter((p) => p.age < p.duration);

    for (const f of this.floatTexts) {
      f.age += dt;
      f.y += dt * 0.75;
    }
    this.floatTexts = this.floatTexts.filter((f) => f.age < f.duration);

    for (const t of this.toasts) t.remaining -= dt;
    this.toasts = this.toasts.filter((t) => t.remaining > 0);
  }

  getUpcomingForecast() {
    const idx = this.waveState === 'prep' ? this.waveIndex + 1 : this.waveIndex;
    const wave = this.map.waves[idx];
    if (!wave) return null;
    const byEntry = {};
    for (const id of Object.keys(this.map.entries)) byEntry[id] = [];
    for (const g of wave.groups) {
      if (!byEntry[g.entry]) byEntry[g.entry] = [];
      const existing = byEntry[g.entry].find((x) => x.type === g.type);
      if (existing) existing.count += g.count;
      else byEntry[g.entry].push({ type: g.type, count: g.count });
    }
    return {
      waveNumber: wave.number,
      totalWaves: this.map.waves.length,
      label: wave.label,
      isPrep: this.waveState === 'prep',
      timer: this.waveTimer,
      floodPeak: wave.floodPeak,
      bossWave: wave.bossWave,
      byEntry,
      colors: ENTRY_COLORS,
    };
  }
}
