import {
  TILE,
  TOWER_DEFS,
  ITEM_DEFS,
  ENEMY_DEFS,
  REISOLATE_COOLDOWN,
  OLD_LINK_SPEED_MULT,
  WITHDRAW_REFUND_RATIO,
} from '../data/defs.js';
import { PRNG } from './prng.js';
import {
  tileKey,
  isBasePassable,
  computeEntryRoutes,
  validateConnectivity,
  findPathToAdjacent,
  diffEntryRoutes,
} from './pathfinding.js';

export const DIR_VECTORS = [
  { dx: 0, dz: -1, label: '北', angle: Math.PI },       // 0: N
  { dx: 1, dz: 0, label: '东', angle: Math.PI * 0.5 },  // 1: E
  { dx: 0, dz: 1, label: '南', angle: 0 },              // 2: S
  { dx: -1, dz: 0, label: '西', angle: -Math.PI * 0.5 },// 3: W
];

export class GameSimulation {
  constructor(map, options = {}) {
    this.map = map;
    this.prng = new PRNG(options.seed ?? 2026072);
    this.simTime = 0;
    this.paused = false;
    this.speed = 1;
    this.status = 'playing'; // 'playing' | 'victory' | 'defeat'
    this.isDemo = Boolean(options.isDemo);

    // Economy & Core
    this.compute = options.startCompute ?? map.startCompute;
    this.intel = options.startIntel ?? map.startIntel;
    this.coreHp = options.maxCoreHp ?? map.maxCoreHp;
    this.maxCoreHp = map.maxCoreHp;

    // Entity collections
    this.nextId = 1;
    this.towers = [];
    this.enemies = [];
    this.isolators = [];     // Emergency Isolator temporary entities on nodes
    this.downgrades = new Map(); // tileKey -> { x, z, remaining, duration }
    this.bossHazards = [];   // { id, kind: 'blackhole'|'ring_lock', tiles: [{x,z}], remaining, duration, ownerId }
    this.telegraphs = [];    // { id, kind, tiles: [{x,z}], targetNodeKey, x, z, remaining, duration, ownerId, payload }
    this.nodeCooldowns = new Map(); // tileKey -> remaining seconds
    this.itemCooldowns = { isolator: 0, downgrade: 0, backup: 0 };

    // Waves
    this.waveIndex = -1; // -1 = pre-wave prep (auto-starts wave 1 after prepTimer)
    this.totalWaves = map.waves.length;
    this.prepTimer = options.skipPrep ? 0.1 : 5.5;
    this.waveActive = false;
    this.spawnQueue = [];
    this.seenEnemyTypes = new Set();

    // Stats for Incident Report
    this.stats = {
      kills: 0,
      bossKills: 0,
      towersBuilt: 0,
      towersLost: 0,
      reroutesTriggered: 0,
      intelEarned: 0,
      computeEarned: 0,
      damageBlocked: 0,
      healsDone: 0,
      encryptionsCleared: 0,
      coreDamageTaken: 0,
    };

    // Event buffers
    this.frameEvents = [];
    this.eventLog = [];
    this.activeAlerts = [];

    // Routing state
    this.flowField = null;
    this.entryRoutes = {};
    this.lastChangedEntries = [];
    this.routeChangeFlash = 0;
    this._passiveIntelTimer = 0;

    this.recomputeRoutes(false);
  }

  emit(type, data = {}) {
    this.frameEvents.push({ type, time: this.simTime, ...data });
  }

  pushLog(level, text) {
    const entry = {
      id: this.nextId++,
      time: this.simTime,
      level, // 'info' | 'warn' | 'alert' | 'success' | 'boss'
      text,
    };
    this.eventLog.unshift(entry);
    if (this.eventLog.length > 40) this.eventLog.pop();
    this.emit('log', entry);
    if (level === 'alert' || level === 'boss' || level === 'warn') {
      this.activeAlerts.push({ ...entry, ttl: level === 'boss' ? 4.5 : 3.2 });
      if (this.activeAlerts.length > 4) this.activeAlerts.shift();
    }
  }

  consumeEvents() {
    const evs = this.frameEvents;
    this.frameEvents = [];
    return evs;
  }

  getTile(x, z) {
    if (x < 0 || x >= this.map.cols || z < 0 || z >= this.map.rows) return TILE.VOID;
    return this.map.tiles[z][x];
  }

  getTowerAt(x, z) {
    return this.towers.find((t) => !t.dead && t.x === x && t.z === z) || null;
  }

  getIsolatorAt(x, z) {
    return this.isolators.find((iso) => !iso.dead && iso.x === x && iso.z === z) || null;
  }

  getNodeMeta(x, z) {
    return this.map.nodes.find((n) => n.x === x && n.z === z) || null;
  }

  isTileDowngraded(x, z) {
    return this.downgrades.has(tileKey(x, z));
  }

  isTileOldLink(x, z) {
    return this.getTile(x, z) === TILE.OLD_LINK || this.isTileDowngraded(x, z);
  }

  isNodeIsolated(x, z) {
    const t = this.getTowerAt(x, z);
    if (t && TOWER_DEFS[t.type].isolatesNode && this.getTile(x, z) === TILE.NODE) return true;
    const iso = this.getIsolatorAt(x, z);
    if (iso) return true;
    return false;
  }

  buildBlockedSet(extraBlockedKeys = [], excludeKeys = []) {
    const blocked = new Set();
    const exclude = new Set(excludeKeys);
    for (const t of this.towers) {
      if (t.dead) continue;
      if (this.getTile(t.x, t.z) === TILE.NODE && TOWER_DEFS[t.type].isolatesNode) {
        const k = tileKey(t.x, t.z);
        if (!exclude.has(k)) blocked.add(k);
      }
    }
    for (const iso of this.isolators) {
      if (iso.dead) continue;
      const k = tileKey(iso.x, iso.z);
      if (!exclude.has(k)) blocked.add(k);
    }
    for (const hz of this.bossHazards) {
      for (const cell of hz.tiles) {
        const k = tileKey(cell.x, cell.z);
        if (!exclude.has(k)) blocked.add(k);
      }
    }
    for (const k of extraBlockedKeys) {
      if (!exclude.has(k)) blocked.add(k);
    }
    return blocked;
  }

  buildDowngradedSet(extraKeys = []) {
    const s = new Set(this.downgrades.keys());
    for (const k of extraKeys) s.add(k);
    return s;
  }

  recomputeRoutes(notify = true, reason = '') {
    const prevRoutes = this.entryRoutes;
    const blocked = this.buildBlockedSet();
    const downgraded = this.buildDowngradedSet();
    const { field, routes } = computeEntryRoutes(this.map, blocked, downgraded);
    this.flowField = field;
    this.entryRoutes = routes;

    if (notify) {
      const changed = diffEntryRoutes(prevRoutes, routes);
      if (changed.length > 0) {
        this.lastChangedEntries = changed;
        this.routeChangeFlash = 2.6;
        this.stats.reroutesTriggered++;
        this.emit('route_changed', { changedEntries: changed, reason });
        const labels = changed.map((id) => `${id}(${this.map.entries[id].name})`).join('、');
        this.pushLog('info', `路由收敛完成：${labels} 已切换路径${reason ? `（${reason}）` : ''}`);
      }
      // Make active ground enemies re-evaluate smoothly without teleporting or crossing blocked cells
      for (const en of this.enemies) {
        if (en.dead || en.flying) continue;
        this._syncEnemyToNewRoutes(en, blocked);
      }
    }
  }

  _syncEnemyToNewRoutes(en, blocked) {
    // Clear ram target if node is no longer isolated
    if (en.ramTarget) {
      if (!this.isNodeIsolated(en.ramTarget.x, en.ramTarget.z)) {
        en.ramTarget = null;
        en.ramPath = null;
        en.ramStepIdx = 0;
      }
    }
    // If enemy is heading into a newly blocked tile, smoothly turn back to its current valid anchor cell
    if (en.targetCell && blocked.has(tileKey(en.targetCell.x, en.targetCell.z))) {
      const rx = Math.round(en.x);
      const rz = Math.round(en.z);
      if (!blocked.has(tileKey(rx, rz)) && isBasePassable(this.getTile(rx, rz))) {
        en.targetCell = { x: rx, z: rz };
      } else if (en.prevCell && !blocked.has(tileKey(en.prevCell.x, en.prevCell.z))) {
        en.targetCell = { x: en.prevCell.x, z: en.prevCell.z };
      }
      en.ramPath = null;
    } else if (en.targetCell) {
      // Check if reversing from current sub-tile toward the new next cell is shorter (smooth U-turn!)
      const rx = Math.round(en.x);
      const rz = Math.round(en.z);
      const nxt = this.flowField?.nextCell?.[rz]?.[rx];
      if (nxt && (nxt.x !== en.targetCell.x || nxt.z !== en.targetCell.z)) {
        // Snap targetCell to rx,rz if not yet there so it pivots smoothly through tile center
        const dToCenter = Math.hypot(rx - en.x, rz - en.z);
        if (dToCenter < 0.35) {
          en.targetCell = { x: nxt.x, z: nxt.z };
        } else {
          en.targetCell = { x: rx, z: rz };
        }
      }
    }
  }

  // =========================================================================
  // PREVIEW & VALIDATION (Tower placement, Node isolation, Items)
  // =========================================================================

  getTowerDeployCost(towerType, x, z) {
    const def = TOWER_DEFS[towerType];
    if (!def) return { compute: 9999, intel: 9999 };
    const isNode = this.getTile(x, z) === TILE.NODE;
    return {
      compute: def.costCompute,
      intel: isNode ? def.costIntelOnNode : 0,
    };
  }

  canPlaceTowerTypeOnTile(towerType, x, z) {
    const def = TOWER_DEFS[towerType];
    if (!def) return { ok: false, reason: '未知设备类型' };
    const tt = this.getTile(x, z);
    const tileName =
      tt === TILE.LINK ? 'link' :
      tt === TILE.OLD_LINK ? 'old_link' :
      tt === TILE.NODE ? 'node' :
      tt === TILE.PLATFORM ? 'platform' : null;
    if (!tileName || !def.placement.includes(tileName)) {
      return { ok: false, reason: `${def.name} 仅可部署于：${def.placementText}` };
    }
    if (this.getTowerAt(x, z)) {
      return { ok: false, reason: '该位置已部署设备' };
    }
    if (this.getIsolatorAt(x, z)) {
      return { ok: false, reason: '该节点存在应急隔离器' };
    }
    for (const hz of this.bossHazards) {
      if (hz.tiles.some((c) => c.x === x && c.z === z)) {
        return { ok: false, reason: '该链路正被异常封锁，暂不可部署' };
      }
    }
    if (tt === TILE.NODE && def.isolatesNode) {
      const cd = this.nodeCooldowns.get(tileKey(x, z)) || 0;
      if (cd > 0.05) {
        return { ok: false, reason: `节点路由收敛冷却中（剩余 ${cd.toFixed(1)}s）` };
      }
    }
    return { ok: true };
  }

  previewTowerDeploy(towerType, x, z) {
    const baseCheck = this.canPlaceTowerTypeOnTile(towerType, x, z);
    const cost = this.getTowerDeployCost(towerType, x, z);
    const def = TOWER_DEFS[towerType];
    const isNodeIso = this.getTile(x, z) === TILE.NODE && def?.isolatesNode;

    if (!baseCheck.ok) {
      return {
        valid: false,
        reason: baseCheck.reason,
        cost,
        changesRoutes: false,
        changedEntries: [],
        previewRoutes: null,
      };
    }

    if (this.compute < cost.compute) {
      return { valid: false, reason: `算力不足（需 ${cost.compute}）`, cost, changesRoutes: false };
    }
    if (this.intel < cost.intel) {
      return { valid: false, reason: `情报不足（需 ${cost.intel}）`, cost, changesRoutes: false };
    }

    if (isNodeIso) {
      const k = tileKey(x, z);
      const nextBlocked = this.buildBlockedSet([k]);
      const check = validateConnectivity(this.map, nextBlocked, this.buildDowngradedSet(), this.enemies);
      if (!check.valid) {
        const who = check.blockedEntries.length > 0
          ? `入口 ${check.blockedEntries.map((b) => `${b.entryId}(${b.name})`).join('、')}`
          : `场上敌军(${check.blockedEnemy?.name || '目标'})`;
        return {
          valid: false,
          sealed: true,
          reason: `禁止封死：隔离此处将导致 ${who} 无路可走`,
          blockedEntries: check.blockedEntries,
          blockedEnemy: check.blockedEnemy,
          cost,
          changesRoutes: false,
        };
      }
      const changedEntries = diffEntryRoutes(this.entryRoutes, check.routes);
      return {
        valid: true,
        cost,
        changesRoutes: changedEntries.length > 0,
        changedEntries,
        previewRoutes: check.routes,
      };
    }

    return {
      valid: true,
      cost,
      changesRoutes: false,
      changedEntries: [],
      previewRoutes: null,
    };
  }

  previewItemUse(itemId, x, z) {
    const def = ITEM_DEFS[itemId];
    if (!def) return { valid: false, reason: '未知道具' };
    const cd = this.itemCooldowns[itemId] || 0;
    if (cd > 0.05) return { valid: false, reason: `冷却中（剩余 ${cd.toFixed(1)}s）` };
    if (def.resource === 'intel' && this.intel < def.cost) {
      return { valid: false, reason: `情报不足（需 ${def.cost}）` };
    }
    if (def.resource === 'compute' && this.compute < def.cost) {
      return { valid: false, reason: `算力不足（需 ${def.cost}）` };
    }

    if (itemId === 'isolator') {
      if (this.getTile(x, z) !== TILE.NODE) return { valid: false, reason: '仅可投放于直通交换节点' };
      if (this.isNodeIsolated(x, z)) return { valid: false, reason: '该节点已处于隔离状态' };
      const ncd = this.nodeCooldowns.get(tileKey(x, z)) || 0;
      if (ncd > 0.05) return { valid: false, reason: `节点再隔离冷却中（${ncd.toFixed(1)}s）` };

      const nextBlocked = this.buildBlockedSet([tileKey(x, z)]);
      const check = validateConnectivity(this.map, nextBlocked, this.buildDowngradedSet(), this.enemies);
      if (!check.valid) {
        const who = check.blockedEntries.length > 0
          ? `入口 ${check.blockedEntries.map((b) => b.entryId).join('、')}`
          : '场上地面敌军';
        return {
          valid: false,
          sealed: true,
          reason: `禁止封死：隔离此处将导致 ${who} 无路可走`,
          blockedEntries: check.blockedEntries,
          blockedEnemy: check.blockedEnemy,
        };
      }
      const changedEntries = diffEntryRoutes(this.entryRoutes, check.routes);
      return {
        valid: true,
        affectedTiles: [{ x, z }],
        changesRoutes: changedEntries.length > 0,
        changedEntries,
        previewRoutes: check.routes,
      };
    }

    if (itemId === 'downgrade') {
      const tt = this.getTile(x, z);
      if (tt !== TILE.LINK && tt !== TILE.OLD_LINK) {
        return { valid: false, reason: '仅可作用于链路区域' };
      }
      const affectedTiles = this.getDowngradeAreaTiles(x, z);
      const extraKeys = affectedTiles.map((c) => tileKey(c.x, c.z));
      const { routes } = computeEntryRoutes(this.map, this.buildBlockedSet(), this.buildDowngradedSet(extraKeys));
      const changedEntries = diffEntryRoutes(this.entryRoutes, routes);
      return {
        valid: true,
        affectedTiles,
        changesRoutes: changedEntries.length > 0,
        changedEntries,
        previewRoutes: routes,
      };
    }

    if (itemId === 'backup') {
      const tower = this.getTowerAt(x, z);
      if (!tower) return { valid: false, reason: '请选择任意己方防御塔' };
      if (tower.hp >= tower.maxHp - 1 && tower.encryptTimer <= 0) {
        return { valid: false, reason: '目标设备满耐久且未受加密' };
      }
      return { valid: true, affectedTiles: [{ x, z }], targetTower: tower };
    }

    return { valid: false, reason: '无效目标' };
  }

  getDowngradeAreaTiles(cx, cz) {
    const r = ITEM_DEFS.downgrade.radius;
    const out = [];
    for (let dz = -2; dz <= 2; dz++) {
      for (let dx = -2; dx <= 2; dx++) {
        if (Math.hypot(dx, dz) > r) continue;
        const x = cx + dx;
        const z = cz + dz;
        const tt = this.getTile(x, z);
        if (tt === TILE.LINK || tt === TILE.OLD_LINK) {
          out.push({ x, z });
        }
      }
    }
    return out;
  }

  // =========================================================================
  // PLAYER ACTIONS
  // =========================================================================

  deployTower(towerType, x, z, dir = 2, free = false) {
    const preview = this.previewTowerDeploy(towerType, x, z);
    if (!free && !preview.valid) {
      this.emit('action_denied', {
        x,
        z,
        reason: preview.reason,
        sealed: Boolean(preview.sealed),
        blockedEntries: preview.blockedEntries || [],
        blockedEnemy: preview.blockedEnemy || null,
      });
      this.pushLog('warn', `操作被拒绝：${preview.reason}`);
      return null;
    }

    const def = TOWER_DEFS[towerType];
    const cost = this.getTowerDeployCost(towerType, x, z);
    if (!free) {
      this.compute -= cost.compute;
      this.intel -= cost.intel;
    }

    const tower = {
      id: this.nextId++,
      type: towerType,
      name: def.name,
      x,
      z,
      dir: def.directional ? dir : 2,
      level: 1,
      branch: null, // 'A' | 'B' for Lv2 branching towers
      hp: def.maxHp,
      maxHp: def.maxHp,
      armor: def.armor || 0,
      shield: 0,
      shieldTimer: 0,
      encryptTimer: 0,
      attackCooldown: 0.15,
      pulseCooldown: def.lv2?.pulseInterval || 3.5,
      autoShieldCooldown: 5.0,
      skillCooldown: 0,
      skillMaxCooldown: def.skill ? def.skill.cooldown : 0,
      investedCompute: cost.compute,
      investedIntel: cost.intel,
      onNode: this.getTile(x, z) === TILE.NODE,
      recoil: 0,
      hitFlash: 0,
      aimYaw: DIR_VECTORS[def.directional ? dir : 2].angle,
      healLinks: [], // [{ towerId, x, z }]
      kills: 0,
      damageDealt: 0,
      dead: false,
    };

    this.towers.push(tower);
    this.stats.towersBuilt++;
    this.emit('tower_deployed', { tower });

    if (tower.onNode && def.isolatesNode) {
      const nodeMeta = this.getNodeMeta(x, z);
      this.emit('node_isolated', { x, z, node: nodeMeta, source: tower.name });
      this.recomputeRoutes(true, `${nodeMeta?.name || '节点'} 已隔离`);
    } else {
      this.pushLog('info', `已部署 ${def.name} 于 (${x},${z})`);
    }
    return tower;
  }

  getUpgradeOptions(tower) {
    if (!tower || tower.dead || tower.level >= 2) return [];
    const def = TOWER_DEFS[tower.type];
    if (def.branches) {
      return [def.branches.A, def.branches.B];
    }
    if (def.lv2) {
      return [{ id: 'lv2', ...def.lv2 }];
    }
    return [];
  }

  upgradeTower(towerId, branchId = 'lv2', free = false) {
    const tower = this.towers.find((t) => t.id === towerId && !t.dead);
    if (!tower || tower.level >= 2) return false;
    const def = TOWER_DEFS[tower.type];
    const spec = def.branches ? def.branches[branchId] : def.lv2;
    if (!spec) return false;

    const costC = spec.costCompute || 0;
    const costI = spec.costIntel || 0;
    if (!free) {
      if (this.compute < costC) {
        this.pushLog('warn', `升级失败：算力不足（需 ${costC}）`);
        this.emit('action_denied', { x: tower.x, z: tower.z, reason: `算力不足（需 ${costC}）` });
        return false;
      }
      if (this.intel < costI) {
        this.pushLog('warn', `升级失败：情报不足（需 ${costI}）`);
        this.emit('action_denied', { x: tower.x, z: tower.z, reason: `情报不足（需 ${costI}）` });
        return false;
      }
      this.compute -= costC;
      this.intel -= costI;
    }

    const hpRatio = tower.hp / tower.maxHp;
    tower.level = 2;
    tower.branch = def.branches ? branchId : null;
    tower.name = spec.name;
    tower.maxHp = spec.maxHp;
    tower.hp = Math.min(tower.maxHp, Math.max(tower.hp + (spec.maxHp - def.maxHp), tower.maxHp * Math.max(hpRatio, 0.7)));
    if (spec.armor !== undefined) tower.armor = spec.armor;
    if (spec.skillCooldown !== undefined) {
      tower.skillMaxCooldown = spec.skillCooldown;
      tower.skillCooldown = Math.min(tower.skillCooldown, spec.skillCooldown);
    }
    tower.investedCompute += costC;
    tower.investedIntel += costI;

    this.emit('tower_upgraded', { tower, branchId: tower.branch });
    this.pushLog('success', `${def.name} 已升级为「${spec.name}」`);
    return true;
  }

  triggerTowerSkill(towerId) {
    const tower = this.towers.find((t) => t.id === towerId && !t.dead);
    if (!tower) return false;
    const def = TOWER_DEFS[tower.type];
    if (!def.skill) return false;
    if (tower.encryptTimer > 0) {
      this.pushLog('warn', `${tower.name} 处于勒索加密状态，无法施放技能！`);
      this.emit('action_denied', { x: tower.x, z: tower.z, reason: '设备被加密，技能锁定' });
      return false;
    }
    if (tower.skillCooldown > 0.05) {
      this.pushLog('warn', `${def.skill.name} 冷却中（剩余 ${tower.skillCooldown.toFixed(1)}s）`);
      return false;
    }

    const branch = tower.branch ? def.branches[tower.branch] : null;
    const lv2 = tower.level >= 2 && def.lv2 ? def.lv2 : null;

    if (def.skill.id === 'snare') {
      const radius = branch?.skillRadius ?? def.skill.radius;
      const duration = branch?.skillDuration ?? def.skill.duration;
      let hitCount = 0;
      for (const en of this.enemies) {
        if (en.dead || en.flying) continue;
        const d = Math.hypot(en.x - tower.x, en.z - tower.z);
        if (d <= radius) {
          en.trappedTimer = Math.max(en.trappedTimer, duration);
          en.trappedByTowerId = tower.id;
          if (branch?.skillWeaken) en.weakenTimer = Math.max(en.weakenTimer, duration);
          if (en.disguised) this._revealEnemy(en, '诱捕暴露');
          hitCount++;
        }
      }
      tower.skillCooldown = tower.skillMaxCooldown;
      this.emit('skill_snare', { tower, x: tower.x, z: tower.z, radius, hitCount });
      this.pushLog('success', `${tower.name} 触发「诱捕」，锁定 ${hitCount} 个目标`);
      return true;
    }

    if (def.skill.id === 'failover') {
      const radius = def.skill.radius + (lv2 ? 0.6 : 0);
      const shieldAmount = lv2?.skillShieldAmount ?? def.skill.shieldAmount;
      const burstHeal = lv2?.skillBurstHeal ?? def.skill.burstHeal;
      const shieldDur = def.skill.shieldDuration;
      let affected = 0;
      let cleansed = 0;

      for (const ally of this.towers) {
        if (ally.dead) continue;
        const d = Math.hypot(ally.x - tower.x, ally.z - tower.z);
        if (d <= radius) {
          const healed = Math.min(ally.maxHp - ally.hp, burstHeal);
          ally.hp = Math.min(ally.maxHp, ally.hp + burstHeal);
          this.stats.healsDone += healed;
          ally.shield = Math.max(ally.shield, shieldAmount);
          ally.shieldTimer = Math.max(ally.shieldTimer, shieldDur);
          if (ally.encryptTimer > 0) {
            ally.encryptTimer = 0;
            cleansed++;
            this.stats.encryptionsCleared++;
          }
          affected++;
        }
      }
      tower.skillCooldown = tower.skillMaxCooldown;
      this.emit('skill_failover', { tower, x: tower.x, z: tower.z, radius, affected, cleansed });
      this.pushLog(
        'success',
        `${tower.name} 激活「冗余切换」：护盾覆盖 ${affected} 座设备${cleansed > 0 ? `，解除 ${cleansed} 处加密` : ''}`
      );
      return true;
    }

    return false;
  }

  withdrawTower(towerId) {
    const tower = this.towers.find((t) => t.id === towerId && !t.dead);
    if (!tower) return false;
    tower.dead = true;
    const refund = Math.round(tower.investedCompute * WITHDRAW_REFUND_RATIO);
    this.compute += refund;
    this._releaseEnemiesBlockedBy(tower.id);
    this.emit('tower_withdrawn', { tower, refund });

    const def = TOWER_DEFS[tower.type];
    if (tower.onNode && def.isolatesNode) {
      const k = tileKey(tower.x, tower.z);
      this.nodeCooldowns.set(k, REISOLATE_COOLDOWN);
      const nodeMeta = this.getNodeMeta(tower.x, tower.z);
      this.emit('node_bypassed', { x: tower.x, z: tower.z, node: nodeMeta, destroyed: false });
      this.recomputeRoutes(true, `${nodeMeta?.name || '节点'} 已撤防直通`);
    } else {
      this.pushLog('info', `已撤下 ${tower.name}，回收 ${refund} 算力`);
    }
    return true;
  }

  useItem(itemId, x, z, free = false) {
    const preview = this.previewItemUse(itemId, x, z);
    if (!free && !preview.valid) {
      this.emit('action_denied', {
        x,
        z,
        reason: preview.reason,
        sealed: Boolean(preview.sealed),
        blockedEntries: preview.blockedEntries || [],
        blockedEnemy: preview.blockedEnemy || null,
      });
      this.pushLog('warn', `道具使用被拒：${preview.reason}`);
      return false;
    }

    const def = ITEM_DEFS[itemId];
    if (!free) {
      if (def.resource === 'intel') this.intel -= def.cost;
      else this.compute -= def.cost;
      this.itemCooldowns[itemId] = def.cooldown;
    }

    if (itemId === 'isolator') {
      const iso = {
        id: this.nextId++,
        x,
        z,
        hp: def.hp,
        maxHp: def.hp,
        remaining: def.duration,
        duration: def.duration,
        hitFlash: 0,
        dead: false,
      };
      this.isolators.push(iso);
      const nodeMeta = this.getNodeMeta(x, z);
      this.emit('item_used', { itemId, x, z, tiles: [{ x, z }] });
      this.emit('node_isolated', { x, z, node: nodeMeta, source: '应急隔离器' });
      this.recomputeRoutes(true, `${nodeMeta?.name || '节点'} 应急隔离`);
      return true;
    }

    if (itemId === 'downgrade') {
      const tiles = this.getDowngradeAreaTiles(x, z);
      for (const c of tiles) {
        this.downgrades.set(tileKey(c.x, c.z), { x: c.x, z: c.z, remaining: def.duration, duration: def.duration });
      }
      this.emit('item_used', { itemId, x, z, tiles });
      this.recomputeRoutes(true, '链路协议降级');
      // Reveal disguised enemies currently standing on downgraded tiles
      for (const en of this.enemies) {
        if (en.dead || en.flying) continue;
        const gx = Math.round(en.x);
        const gz = Math.round(en.z);
        if (this.downgrades.has(tileKey(gx, gz))) {
          this._revealEnemy(en, '协议降级显形');
        }
      }
      return true;
    }

    if (itemId === 'backup') {
      const tower = this.getTowerAt(x, z);
      if (!tower) return false;
      const heal = Math.round(tower.maxHp * def.healRatio);
      const actual = Math.min(tower.maxHp - tower.hp, heal);
      tower.hp = Math.min(tower.maxHp, tower.hp + heal);
      this.stats.healsDone += actual;
      let cleared = false;
      if (tower.encryptTimer > 0) {
        tower.encryptTimer = 0;
        cleared = true;
        this.stats.encryptionsCleared++;
      }
      this.emit('item_used', { itemId, x, z, towerId: tower.id, heal: actual, cleared });
      this.pushLog('success', `备份还原：${tower.name} 恢复 ${actual} 生命${cleared ? '并解除加密' : ''}`);
      return true;
    }

    return false;
  }

  // =========================================================================
  // WAVE MANAGEMENT & FORECAST
  // =========================================================================

  getNextWaveForecast() {
    const idx = this.waveActive ? this.waveIndex + 1 : Math.max(0, this.waveIndex + 1);
    if (idx >= this.totalWaves) return null;
    const wave = this.map.waves[idx];
    const byEntry = {};
    for (const eid of Object.keys(this.map.entries).sort()) {
      byEntry[eid] = { entry: this.map.entries[eid], counts: {} };
    }
    for (const grp of wave.groups) {
      if (!byEntry[grp.entry]) continue;
      byEntry[grp.entry].counts[grp.type] = (byEntry[grp.entry].counts[grp.type] || 0) + grp.count;
    }
    return {
      waveNum: wave.waveNum,
      title: wave.title,
      isSurge: wave.isSurge,
      isBoss: wave.isBoss,
      byEntry,
    };
  }

  callNextWaveEarly() {
    if (this.status !== 'playing' || this.waveActive || this.isDemo) return false;
    if (this.waveIndex + 1 >= this.totalWaves) return false;
    const bonus = Math.min(25, Math.round(this.prepTimer * 3.5));
    if (bonus > 0) {
      this.compute += bonus;
      this.stats.computeEarned += bonus;
    }
    this.prepTimer = 0;
    this._startNextWave();
    return true;
  }

  _startNextWave() {
    this.waveIndex++;
    if (this.waveIndex >= this.totalWaves) return;
    const wave = this.map.waves[this.waveIndex];
    this.waveActive = true;
    this.spawnQueue = [];

    for (const grp of wave.groups) {
      for (let i = 0; i < grp.count; i++) {
        this.spawnQueue.push({
          time: this.simTime + (grp.delay || 0) + i * grp.interval,
          entry: grp.entry,
          type: grp.type,
        });
      }
    }
    this.spawnQueue.sort((a, b) => a.time - b.time);

    if (wave.isBoss) {
      this.pushLog('boss', `第 ${wave.waveNum} 波 · ${wave.title} — 高危主脑信号正在接入！`);
      this.emit('boss_wave', { wave });
    } else if (wave.isSurge) {
      this.pushLog('alert', `第 ${wave.waveNum} 波 · ${wave.title} — 全入口并发洪峰预警！`);
      this.emit('surge_wave', { wave });
    } else {
      this.pushLog('info', `第 ${wave.waveNum}/${this.totalWaves} 波开始：${wave.title}`);
    }
    this.emit('wave_start', { waveNum: wave.waveNum, wave });
  }

  spawnEnemy(type, entryId, overridePos = null, opts = {}) {
    const def = ENEMY_DEFS[type];
    if (!def) return null;
    const entry = this.map.entries[entryId] || Object.values(this.map.entries)[0];
    const sx = overridePos ? overridePos.x : entry.x;
    const sz = overridePos ? overridePos.z : entry.z;

    // Gentle HP scaling in later waves so difficulty curve stays crisp
    const waveScale = this.isDemo ? 1.0 : 1.0 + Math.max(0, this.waveIndex) * (def.isBoss ? 0.0 : 0.045);
    const maxHp = Math.round((opts.hp ?? def.maxHp) * waveScale);

    // Determine target exit for flying enemies
    let flyExit = null;
    if (def.flying) {
      let bestD = Infinity;
      for (const ex of Object.values(this.map.exits)) {
        const d = Math.hypot(ex.x - sx, ex.z - sz);
        if (d < bestD) {
          bestD = d;
          flyExit = ex;
        }
      }
    }

    const enemy = {
      id: this.nextId++,
      type,
      name: def.name,
      isBoss: Boolean(def.isBoss),
      entryId,
      x: sx,
      z: sz,
      y: def.flying ? 2.35 : 0.0,
      prevCell: { x: Math.round(sx), z: Math.round(sz) },
      targetCell: null,
      flyTarget: flyExit ? { x: flyExit.x, z: flyExit.z, exitId: flyExit.id } : null,
      yaw: 0,
      hp: opts.currentHp ?? maxHp,
      maxHp,
      shield: opts.shield ?? 0,
      maxShield: opts.shield ?? 0,
      armor: def.armor || 0,
      speed: def.speed,
      blockWeight: def.blockWeight,
      flying: Boolean(def.flying),
      disguised: Boolean(def.disguisedStart && !opts.revealed),
      cloaked: type === 'boss_shadow' && !opts.revealed && (opts.phase ?? 1) === 1,
      revealedTempTimer: 0,
      hasSplit: Boolean(opts.hasSplit),
      passedNodes: new Set(),
      blockedByTowerId: null,
      attackCooldown: 0.4,
      shotCounter: 0,
      abilityCooldown: opts.abilityCooldown ?? (def.isBoss ? 4.5 : 2.5),
      secondaryCooldown: opts.secondaryCooldown ?? 5.5,
      slowTimer: 0,
      slowFactor: 1.0,
      vulnTimer: 0,
      trappedTimer: 0,
      trappedByTowerId: null,
      weakenTimer: 0,
      ramTarget: null,
      ramPath: null,
      ramStepIdx: 0,
      phase: opts.phase ?? 1,
      animPhase: this.prng.range(0, Math.PI * 2),
      attackAnim: 0,
      hitFlash: 0,
      dead: false,
      reachedExit: false,
    };

    if (!def.flying) {
      const gx = Math.round(sx);
      const gz = Math.round(sz);
      const nxt = this.flowField?.nextCell?.[gz]?.[gx];
      enemy.targetCell = nxt ? { x: nxt.x, z: nxt.z } : { x: gx, z: gz };
    }

    this.enemies.push(enemy);

    if (!this.seenEnemyTypes.has(type)) {
      this.seenEnemyTypes.add(type);
      if (def.isBoss) {
        this.emit('boss_spawn', { enemy });
      } else if (!this.isDemo) {
        this.pushLog('warn', `新威胁特征入网：「${def.name}」(${def.role})`);
        this.emit('new_enemy', { type, def });
      }
    }
    return enemy;
  }

  // =========================================================================
  // MAIN SIMULATION TICK (Fixed dt, 100% deterministic)
  // =========================================================================

  step(dt) {
    if (this.status !== 'playing' || this.paused) return;
    const scaledDt = dt * this.speed;
    // Sub-step so physics stays identical at 1x, 2x, and any videoExport fps
    const maxSub = 1 / 45;
    let rem = scaledDt;
    while (rem > 1e-6) {
      const sub = Math.min(rem, maxSub);
      this._stepSub(sub);
      rem -= sub;
      if (this.status !== 'playing') break;
    }
  }

  _stepSub(dt) {
    this.simTime += dt;
    if (this.routeChangeFlash > 0) this.routeChangeFlash = Math.max(0, this.routeChangeFlash - dt);

    // Active alert banner timers
    for (let i = this.activeAlerts.length - 1; i >= 0; i--) {
      this.activeAlerts[i].ttl -= dt;
      if (this.activeAlerts[i].ttl <= 0) this.activeAlerts.splice(i, 1);
    }

    // 1. Timers: item cooldowns, node re-isolation cooldowns, temporary downgrades, isolators, boss hazards
    this._updateTimersAndTerrain(dt);

    // 2. Wave spawning & passive economy
    this._updateWavesAndEconomy(dt);

    // 3. Boss telegraphs & abilities
    this._updateTelegraphs(dt);

    // 4. Blocking assignment (refresh blockers before movement & combat)
    this._updateBlocking();

    // 5. Enemy movement, node splitting, ramming, ranged attacks, Boss phases
    this._updateEnemies(dt);

    // 6. Tower detection, attacks, healing, cooldowns
    this._updateTowers(dt);

    // 7. Cleanup dead entities & check win/loss
    this._cleanupAndCheckOutcome();
  }

  _updateTimersAndTerrain(dt) {
    let topologyChanged = false;
    let topoReason = '';

    for (const k of Object.keys(this.itemCooldowns)) {
      if (this.itemCooldowns[k] > 0) this.itemCooldowns[k] = Math.max(0, this.itemCooldowns[k] - dt);
    }

    for (const [k, rem] of this.nodeCooldowns.entries()) {
      const n = rem - dt;
      if (n <= 0) this.nodeCooldowns.delete(k);
      else this.nodeCooldowns.set(k, n);
    }

    for (const [k, dg] of this.downgrades.entries()) {
      dg.remaining -= dt;
      if (dg.remaining <= 0) {
        this.downgrades.delete(k);
        topologyChanged = true;
        topoReason = '协议降级结束';
      }
    }

    for (const iso of this.isolators) {
      if (iso.dead) continue;
      if (iso.hitFlash > 0) iso.hitFlash = Math.max(0, iso.hitFlash - dt * 3.5);
      iso.remaining -= dt;
      if (iso.remaining <= 0 || iso.hp <= 0) {
        const destroyed = iso.hp <= 0;
        iso.dead = true;
        this.nodeCooldowns.set(tileKey(iso.x, iso.z), REISOLATE_COOLDOWN);
        const nodeMeta = this.getNodeMeta(iso.x, iso.z);
        this.emit('node_bypassed', { x: iso.x, z: iso.z, node: nodeMeta, destroyed });
        this.pushLog(
          destroyed ? 'alert' : 'info',
          `${nodeMeta?.name || '节点'} 应急隔离器${destroyed ? '被冲毁' : '到期失效'}，链路恢复直通`
        );
        topologyChanged = true;
        topoReason = destroyed ? '隔离器被冲毁' : '隔离器失效';
      }
    }
    this.isolators = this.isolators.filter((i) => !i.dead);

    for (let i = this.bossHazards.length - 1; i >= 0; i--) {
      const hz = this.bossHazards[i];
      hz.remaining -= dt;
      if (hz.remaining <= 0) {
        this.bossHazards.splice(i, 1);
        topologyChanged = true;
        topoReason = hz.kind === 'blackhole' ? '伪路由黑洞消退' : '运维环锁死解除';
      }
    }

    if (topologyChanged) {
      this.recomputeRoutes(true, topoReason);
    }
  }

  _updateWavesAndEconomy(dt) {
    if (!this.isDemo) {
      if (!this.waveActive && this.waveIndex + 1 < this.totalWaves) {
        this.prepTimer -= dt;
        if (this.prepTimer <= 0) {
          this._startNextWave();
        }
      }
    }

    while (this.spawnQueue.length > 0 && this.spawnQueue[0].time <= this.simTime) {
      const item = this.spawnQueue.shift();
      this.spawnEnemy(item.type, item.entry);
    }

    const inCombat = this.waveActive || this.enemies.length > 0;
    if (inCombat) {
      const cGain = 4.2 * dt;
      this.compute += cGain;
      this.stats.computeEarned += cGain;

      // Passive Intel earned by defending isolated switch nodes with Firewall / Air-Gap (not Emergency Isolator)
      this._passiveIntelTimer += dt;
      if (this._passiveIntelTimer >= 1.8) {
        const elapsed = this._passiveIntelTimer;
        this._passiveIntelTimer = 0;
        for (const t of this.towers) {
          if (t.dead || !t.onNode) continue;
          const def = TOWER_DEFS[t.type];
          if (!def.isolatesNode) continue;
          const rate = t.level >= 2 && def.lv2?.intelPerSecOnNode ? def.lv2.intelPerSecOnNode : (def.intelPerSecOnNode || 0);
          if (rate > 0) {
            const gain = Math.round(rate * elapsed * 10) / 10;
            this.intel += gain;
            this.stats.intelEarned += gain;
            this.emit('intel_tick', { x: t.x, z: t.z, amount: gain });
          }
        }
      }
    }

    // Check wave completion
    if (!this.isDemo && this.waveActive && this.spawnQueue.length === 0 && this.enemies.length === 0) {
      this.waveActive = false;
      const waveBonusIntel = 18 + Math.floor(this.waveIndex * 1.5);
      const waveBonusCompute = 45 + this.waveIndex * 4;
      this.intel += waveBonusIntel;
      this.compute += waveBonusCompute;
      this.stats.intelEarned += waveBonusIntel;
      this.stats.computeEarned += waveBonusCompute;
      this.emit('wave_clear', { waveNum: this.waveIndex + 1, intel: waveBonusIntel, compute: waveBonusCompute });
      this.pushLog('success', `第 ${this.waveIndex + 1} 波肃清！回收 +${waveBonusCompute} 算力，+${waveBonusIntel} 情报`);

      if (this.waveIndex + 1 >= this.totalWaves) {
        this.status = 'victory';
        this.emit('victory', { stats: this.stats });
      } else {
        this.prepTimer = 7.5;
      }
    }
  }

  _updateTelegraphs(dt) {
    for (let i = this.telegraphs.length - 1; i >= 0; i--) {
      const tg = this.telegraphs[i];
      tg.remaining -= dt;
      if (tg.remaining <= 0) {
        this.telegraphs.splice(i, 1);
        this._executeTelegraph(tg);
      }
    }
  }

  _executeTelegraph(tg) {
    if (tg.kind === 'wankui_surge') {
      // Heavy damage to node tower or instantly shatter emergency isolator
      const target = tg.tiles[0];
      if (!target) return;
      this.emit('boss_surge_hit', { x: target.x, z: target.z, ownerId: tg.ownerId });
      const iso = this.getIsolatorAt(target.x, target.z);
      if (iso) {
        iso.hp = 0; // Shatters Emergency Isolator immediately!
        iso.hitFlash = 1;
      }
      const tower = this.getTowerAt(target.x, target.z);
      if (tower) {
        this.damageTower(tower, tg.damage || 260, { fromX: tg.fromX, fromZ: tg.fromZ, isRam: true });
      }
    } else if (tg.kind === 'mirage_blackhole' || tg.kind === 'shadow_lock') {
      // Verify entry connectivity before committing; displace any unit currently standing on the locking cells to an adjacent open cell
      const candidateKeys = tg.tiles.map((c) => tileKey(c.x, c.z));
      const candidateSet = new Set(candidateKeys);
      const testBlocked = this.buildBlockedSet(candidateKeys);
      const outsideEnemies = this.enemies.filter(
        (e) => !e.dead && !e.flying && !candidateSet.has(tileKey(Math.round(e.x), Math.round(e.z)))
      );
      const check = validateConnectivity(this.map, testBlocked, this.buildDowngradedSet(), outsideEnemies);
      if (!check.valid) {
        if (tg.tiles.length > 1) {
          const k0 = tileKey(tg.tiles[0].x, tg.tiles[0].z);
          const singleOut = this.enemies.filter(
            (e) => !e.dead && !e.flying && tileKey(Math.round(e.x), Math.round(e.z)) !== k0
          );
          const singleCheck = validateConnectivity(
            this.map,
            this.buildBlockedSet([k0]),
            this.buildDowngradedSet(),
            singleOut
          );
          if (singleCheck.valid) {
            tg.tiles = [tg.tiles[0]];
          } else {
            return;
          }
        } else {
          return;
        }
      }

      const finalBlocked = this.buildBlockedSet(tg.tiles.map((c) => tileKey(c.x, c.z)));
      const lockedSet = new Set(tg.tiles.map((c) => tileKey(c.x, c.z)));
      // Displace any ground unit currently inside the locking tiles onto nearest adjacent open passable tile
      for (const en of this.enemies) {
        if (en.dead || en.flying) continue;
        const rx = Math.round(en.x);
        const rz = Math.round(en.z);
        if (!lockedSet.has(tileKey(rx, rz))) continue;
        let bestAdj = null;
        let bestDist = Infinity;
        for (let rad = 1; rad <= 3 && !bestAdj; rad++) {
          for (let dz = -rad; dz <= rad; dz++) {
            for (let dx = -rad; dx <= rad; dx++) {
              if (Math.abs(dx) + Math.abs(dz) !== rad) continue;
              const nx = rx + dx;
              const nz = rz + dz;
              if (isBasePassable(this.getTile(nx, nz)) && !finalBlocked.has(tileKey(nx, nz))) {
                const d = Math.hypot(nx - en.x, nz - en.z);
                if (d < bestDist) {
                  bestDist = d;
                  bestAdj = { x: nx, z: nz };
                }
              }
            }
          }
        }
        if (bestAdj) {
          en.x = bestAdj.x;
          en.z = bestAdj.z;
          en.prevCell = { x: bestAdj.x, z: bestAdj.z };
          en.targetCell = null;
        }
      }

      const kind = tg.kind === 'mirage_blackhole' ? 'blackhole' : 'ring_lock';
      this.bossHazards.push({
        id: this.nextId++,
        kind,
        tiles: tg.tiles,
        remaining: tg.hazardDuration || 12,
        duration: tg.hazardDuration || 12,
        ownerId: tg.ownerId,
      });
      this.emit('boss_hazard_active', { kind, tiles: tg.tiles, ownerId: tg.ownerId });
      this.pushLog(
        'boss',
        kind === 'blackhole'
          ? `蜃楼制造「伪路由黑洞」截断链路，全网路由重新收敛！`
          : `蛰影发动「破坏」，锁死前方运维环路段，流量强制改道！`
      );
      this.recomputeRoutes(true, kind === 'blackhole' ? '蜃楼伪路由黑洞' : '蛰影锁死运维环');
    }
  }

  _updateBlocking() {
    // Release stale blocks
    const towerUsed = new Map();
    for (const t of this.towers) {
      if (t.dead) continue;
      const cap = this._getTowerBlockCap(t);
      if (cap > 0) towerUsed.set(t.id, 0);
    }

    for (const en of this.enemies) {
      if (en.dead || en.flying || en.blockWeight <= 0) {
        en.blockedByTowerId = null;
        continue;
      }
      if (en.blockedByTowerId !== null) {
        const blocker = this.towers.find((t) => t.id === en.blockedByTowerId && !t.dead);
        if (!blocker || Math.hypot(en.x - blocker.x, en.z - blocker.z) > 0.92) {
          en.blockedByTowerId = null;
        } else {
          const used = towerUsed.get(blocker.id) ?? 99;
          const cap = this._getTowerBlockCap(blocker);
          if (used + en.blockWeight <= cap) {
            towerUsed.set(blocker.id, used + en.blockWeight);
          } else {
            en.blockedByTowerId = null;
          }
        }
      }
    }

    // Assign unblocked ground enemies stepping onto link blockers (Firewall / Honeypot on links)
    for (const en of this.enemies) {
      if (en.dead || en.flying || en.blockWeight <= 0 || en.blockedByTowerId !== null) continue;
      // Flood Swarm actively ramming an isolated node does not get stopped unless crossing a link blocker
      for (const t of this.towers) {
        if (t.dead || t.onNode) continue;
        const cap = this._getTowerBlockCap(t);
        if (cap <= 0) continue;
        const used = towerUsed.get(t.id) ?? 0;
        if (used + en.blockWeight > cap) continue;
        if (Math.hypot(en.x - t.x, en.z - t.z) <= 0.68) {
          en.blockedByTowerId = t.id;
          towerUsed.set(t.id, used + en.blockWeight);
          if (en.disguised) this._revealEnemy(en, '防线拦截显形');
          break;
        }
      }
    }
  }

  _getTowerBlockCap(tower) {
    const def = TOWER_DEFS[tower.type];
    if (tower.onNode) return 0; // Node towers isolate the tile rather than standing inside traffic
    if (tower.level >= 2) {
      if (tower.branch && def.branches?.[tower.branch]?.blockCap !== undefined) {
        return def.branches[tower.branch].blockCap;
      }
      if (def.lv2?.blockCap !== undefined) return def.lv2.blockCap;
    }
    return def.blockCap || 0;
  }

  _releaseEnemiesBlockedBy(towerId) {
    for (const en of this.enemies) {
      if (en.blockedByTowerId === towerId) en.blockedByTowerId = null;
    }
  }

  _updateEnemies(dt) {
    const blocked = this.buildBlockedSet();
    const downgraded = this.buildDowngradedSet();

    for (const en of this.enemies) {
      if (en.dead) continue;
      const def = ENEMY_DEFS[en.type];
      en.animPhase += dt * (en.speed * 4.5 + 1.5);
      if (en.attackAnim > 0) en.attackAnim = Math.max(0, en.attackAnim - dt * 3.0);
      if (en.hitFlash > 0) en.hitFlash = Math.max(0, en.hitFlash - dt * 4.0);
      if (en.slowTimer > 0) {
        en.slowTimer -= dt;
        if (en.slowTimer <= 0) en.slowFactor = 1.0;
      }
      if (en.vulnTimer > 0) en.vulnTimer = Math.max(0, en.vulnTimer - dt);
      if (en.weakenTimer > 0) en.weakenTimer = Math.max(0, en.weakenTimer - dt);
      if (en.revealedTempTimer > 0) en.revealedTempTimer = Math.max(0, en.revealedTempTimer - dt);

      if (en.trappedTimer > 0) {
        en.trappedTimer -= dt;
        // Honeypot Branch B DoT while trapped
        if (en.trappedByTowerId) {
          const hpTower = this.towers.find((t) => t.id === en.trappedByTowerId && !t.dead);
          if (hpTower && hpTower.type === 'honeypot' && hpTower.branch === 'B') {
            this.damageEnemy(en, TOWER_DEFS.honeypot.branches.B.skillDot * dt, {
              sourceTower: hpTower,
              silent: true,
            });
            if (en.dead) continue;
          }
        }
      }

      if (en.attackCooldown > 0) en.attackCooldown -= dt;
      if (en.abilityCooldown > 0) en.abilityCooldown -= dt;
      if (en.secondaryCooldown > 0) en.secondaryCooldown -= dt;

      // 1) Boss phase transitions & special abilities
      if (en.isBoss) {
        this._updateBossBehavior(en, def, dt);
      }

      // 2) Packer support shield pulse
      if (en.type === 'packer' && en.abilityCooldown <= 0) {
        this._castPackerShield(en, def);
        en.abilityCooldown = def.shieldInterval;
      }

      // 3) Ransomware ranged attack & encryption (moves while attacking!)
      if (en.type === 'ransom' && en.attackCooldown <= 0) {
        const target = this._findRansomTarget(en, def.attackRange);
        if (target) {
          en.shotCounter++;
          const dmgMult = en.weakenTimer > 0 ? 0.6 : 1.0;
          const applyEnc = en.shotCounter % def.encryptEveryShots === 0;
          en.attackAnim = 1.0;
          en.attackCooldown = def.attackInterval;
          this.emit('enemy_ranged', {
            enemyId: en.id,
            kind: 'ransom',
            fromX: en.x,
            fromZ: en.z,
            toX: target.x,
            toZ: target.z,
            encrypt: applyEnc,
          });
          this.damageTower(target, def.attackDamage * dmgMult, {
            fromX: en.x,
            fromZ: en.z,
            encrypt: applyEnc ? def.encryptDuration : 0,
            attacker: en,
          });
        }
      }

      // 4) If blocked by a link tower, engage in melee!
      if (en.blockedByTowerId !== null) {
        const blocker = this.towers.find((t) => t.id === en.blockedByTowerId && !t.dead);
        if (blocker) {
          en.yaw = Math.atan2(blocker.x - en.x, blocker.z - en.z);
          if (en.attackCooldown <= 0 && def.attackDamage > 0) {
            const dmgMult = en.weakenTimer > 0 ? 0.6 : 1.0;
            en.attackAnim = 1.0;
            en.attackCooldown = def.attackInterval;
            this.damageTower(blocker, def.attackDamage * dmgMult, {
              fromX: en.x,
              fromZ: en.z,
              melee: true,
              attacker: en,
            });
          }
          continue; // Stopped while blocked
        }
      }

      // 5) Flood Swarm seeking nearby isolated node to ram!
      if (en.type === 'flood' && en.trappedTimer <= 0) {
        const handledRam = this._updateFloodSwarmRam(en, def, blocked, downgraded, dt);
        if (handledRam) continue;
      }

      // 6) Trapped enemies cannot move (but can attack nearby Honeypot if adjacent)
      if (en.trappedTimer > 0) {
        if (en.trappedByTowerId && en.attackCooldown <= 0 && def.attackDamage > 0) {
          const hpTower = this.towers.find((t) => t.id === en.trappedByTowerId && !t.dead);
          if (hpTower && Math.hypot(hpTower.x - en.x, hpTower.z - en.z) <= 1.25) {
            const dmgMult = en.weakenTimer > 0 ? 0.6 : 1.0;
            en.attackAnim = 1.0;
            en.attackCooldown = def.attackInterval;
            this.damageTower(hpTower, def.attackDamage * dmgMult, {
              fromX: en.x,
              fromZ: en.z,
              melee: true,
              attacker: en,
            });
          }
        }
        continue;
      }

      // 7) Movement (Flying vs Ground Flow-Field)
      if (en.flying) {
        this._moveFlyingEnemy(en, def, dt);
      } else {
        this._moveGroundEnemy(en, def, blocked, dt);
      }
    }
  }

  _moveFlyingEnemy(en, def, dt) {
    if (!en.flyTarget) return;
    const dx = en.flyTarget.x - en.x;
    const dz = en.flyTarget.z - en.z;
    const dist = Math.hypot(dx, dz);
    const spd = en.speed * en.slowFactor;
    if (dist <= spd * dt + 0.12) {
      this._onEnemyReachExit(en, def);
    } else {
      en.x += (dx / dist) * spd * dt;
      en.z += (dz / dist) * spd * dt;
      en.yaw = Math.atan2(dx, dz);
    }
  }

  _moveGroundEnemy(en, def, blocked, dt) {
    const gx = Math.round(en.x);
    const gz = Math.round(en.z);
    const onOld = this.isTileOldLink(gx, gz);
    if (onOld) {
      if (en.disguised) this._revealEnemy(en, '旧协议链路显形');
      if (en.cloaked) en.revealedTempTimer = Math.max(en.revealedTempTimer, 0.5);
    }

    const oldMult = onOld ? OLD_LINK_SPEED_MULT : 1.0;
    const spd = en.speed * oldMult * en.slowFactor;
    let remainingMove = spd * dt;

    for (let guard = 0; guard < 3 && remainingMove > 1e-5; guard++) {
      if (!en.targetCell) {
        const nxt = this.flowField?.nextCell?.[gz]?.[gx];
        if (!nxt) break;
        en.targetCell = { x: nxt.x, z: nxt.z };
      }

      const tx = en.targetCell.x;
      const tz = en.targetCell.z;
      const dx = tx - en.x;
      const dz = tz - en.z;
      const dist = Math.hypot(dx, dz);

      if (dist <= remainingMove + 0.02) {
        en.x = tx;
        en.z = tz;
        remainingMove = Math.max(0, remainingMove - dist);
        en.prevCell = { x: tx, z: tz };

        // Check exit reached
        if (this.getTile(tx, tz) === TILE.EXIT) {
          this._onEnemyReachExit(en, def);
          return;
        }

        // Worm replication when passing through an open switch node for the first time
        if (def.splitsAtNode && !en.hasSplit && this.getTile(tx, tz) === TILE.NODE && !this.isNodeIsolated(tx, tz)) {
          const nk = tileKey(tx, tz);
          if (!en.passedNodes.has(nk)) {
            en.passedNodes.add(nk);
            en.hasSplit = true;
            const clone = this.spawnEnemy(
              'worm',
              en.entryId,
              { x: tx - dx * 0.25, z: tz - dz * 0.25 },
              { hasSplit: true, currentHp: Math.round(en.maxHp * 0.78) }
            );
            if (clone) {
              clone.targetCell = { x: tx, z: tz };
              this.emit('worm_split', { x: tx, z: tz, parentId: en.id, cloneId: clone.id });
            }
          }
        }

        // Pick next flow-field cell
        const nxt = this.flowField?.nextCell?.[tz]?.[tx];
        if (nxt && !blocked.has(tileKey(nxt.x, nxt.z))) {
          en.targetCell = { x: nxt.x, z: nxt.z };
        } else {
          en.targetCell = null;
          break;
        }
      } else {
        en.x += (dx / dist) * remainingMove;
        en.z += (dz / dist) * remainingMove;
        en.yaw = Math.atan2(dx, dz);
        remainingMove = 0;
      }
    }
  }

  _updateFloodSwarmRam(en, def, blocked, downgraded, dt) {
    // Check if an isolated node exists within seek radius
    if (!en.ramTarget || !this.isNodeIsolated(en.ramTarget.x, en.ramTarget.z)) {
      en.ramTarget = null;
      en.ramPath = null;
      let bestNode = null;
      let bestDist = def.ramSeekRadius;
      for (const node of this.map.nodes) {
        if (!this.isNodeIsolated(node.x, node.z)) continue;
        const d = Math.hypot(node.x - en.x, node.z - en.z);
        if (d < bestDist) {
          const path = findPathToAdjacent(this.map, Math.round(en.x), Math.round(en.z), node.x, node.z, blocked, downgraded);
          if (path && path.length > 0) {
            bestDist = d;
            bestNode = { x: node.x, z: node.z, path };
          }
        }
      }
      if (bestNode) {
        en.ramTarget = { x: bestNode.x, z: bestNode.z };
        en.ramPath = bestNode.path;
        en.ramStepIdx = bestNode.path.length > 1 ? 1 : 0;
      }
    }

    if (!en.ramTarget) return false;

    // Check if already adjacent to the isolated node -> RAM IT!
    const distToNode = Math.hypot(en.ramTarget.x - en.x, en.ramTarget.z - en.z);
    if (distToNode <= 1.18) {
      en.yaw = Math.atan2(en.ramTarget.x - en.x, en.ramTarget.z - en.z);
      if (en.attackCooldown <= 0) {
        en.attackAnim = 1.0;
        en.attackCooldown = def.attackInterval;
        const dmgMult = en.weakenTimer > 0 ? 0.6 : 1.0;
        const dmg = def.nodeRamDamage * dmgMult;
        this.emit('node_ram', {
          enemyId: en.id,
          fromX: en.x,
          fromZ: en.z,
          toX: en.ramTarget.x,
          toZ: en.ramTarget.z,
        });
        const iso = this.getIsolatorAt(en.ramTarget.x, en.ramTarget.z);
        if (iso) {
          iso.hp -= dmg;
          iso.hitFlash = 1.0;
          this.emit('damage_number', { x: iso.x, z: iso.z, amount: Math.round(dmg), color: '#fb7185' });
        } else {
          const tower = this.getTowerAt(en.ramTarget.x, en.ramTarget.z);
          if (tower) {
            this.damageTower(tower, dmg, {
              fromX: en.x,
              fromZ: en.z,
              isRam: true,
              attacker: en,
            });
          }
        }
      }
      return true;
    }

    // Move along ramPath toward the adjacent tile
    if (en.ramPath && en.ramStepIdx < en.ramPath.length) {
      const wp = en.ramPath[en.ramStepIdx];
      const onOld = this.isTileOldLink(Math.round(en.x), Math.round(en.z));
      const spd = en.speed * (onOld ? OLD_LINK_SPEED_MULT : 1.0) * en.slowFactor;
      const dx = wp.x - en.x;
      const dz = wp.z - en.z;
      const d = Math.hypot(dx, dz);
      if (d <= spd * dt + 0.04) {
        en.x = wp.x;
        en.z = wp.z;
        en.ramStepIdx++;
      } else {
        en.x += (dx / d) * spd * dt;
        en.z += (dz / d) * spd * dt;
        en.yaw = Math.atan2(dx, dz);
      }
      return true;
    }

    return false;
  }

  _updateBossBehavior(en, def, dt) {
    const hpRatio = en.hp / en.maxHp;

    // --- BOSS 1: 万傀 (WanKui) ---
    if (en.type === 'boss_wankui') {
      if (en.phase === 1 && hpRatio <= def.phase2HpRatio) {
        en.phase = 2;
        this.emit('boss_phase', { enemy: en, phase: 2, label: '傀儡增殖' });
        this.pushLog('boss', '万傀进入二阶段【傀儡增殖】：开始持续释放僵尸蠕虫群！');
        this._spawnBossMinions(en, 'worm', 3);
        en.secondaryCooldown = def.swarmInterval;
      }
      if (en.abilityCooldown <= 0) {
        // Pick nearest isolated node or nearest tower within 5.5 tiles for Surge telegraph
        let targetTile = null;
        let bestD = 7.0;
        for (const node of this.map.nodes) {
          if (!this.isNodeIsolated(node.x, node.z)) continue;
          const d = Math.hypot(node.x - en.x, node.z - en.z);
          if (d < bestD) {
            bestD = d;
            targetTile = { x: node.x, z: node.z };
          }
        }
        if (!targetTile) {
          for (const t of this.towers) {
            if (t.dead) continue;
            const d = Math.hypot(t.x - en.x, t.z - en.z);
            if (d < 4.5) {
              targetTile = { x: t.x, z: t.z };
              break;
            }
          }
        }
        if (targetTile) {
          this.telegraphs.push({
            id: this.nextId++,
            kind: 'wankui_surge',
            tiles: [targetTile],
            fromX: en.x,
            fromZ: en.z,
            remaining: def.surgeTelegraph,
            duration: def.surgeTelegraph,
            damage: def.surgeDamage,
            ownerId: en.id,
          });
          this.emit('boss_telegraph', { kind: 'wankui_surge', tiles: [targetTile], ownerId: en.id });
          this.pushLog('boss', `预警：万傀正在蓄力「洪峰」冲击 (${targetTile.x},${targetTile.z})！`);
        }
        en.abilityCooldown = en.phase >= 2 ? def.surgeInterval * 0.78 : def.surgeInterval;
      }
      if (en.phase >= 2 && en.secondaryCooldown <= 0) {
        this._spawnBossMinions(en, 'worm', 3);
        en.secondaryCooldown = def.swarmInterval;
      }
    }

    // --- BOSS 2: 蜃楼 (Mirage) ---
    if (en.type === 'boss_mirage') {
      if (en.phase === 1 && hpRatio <= def.phase2HpRatio) {
        en.phase = 2;
        this.emit('boss_phase', { enemy: en, phase: 2, label: '路由风暴' });
        this.pushLog('boss', '蜃楼进入二阶段【路由风暴】：周期性撕裂附近友塔护盾！');
        en.secondaryCooldown = 2.0;
      }
      if (en.abilityCooldown <= 0) {
        const candidate = this._pickNonSealingForwardTiles(en, 1);
        if (candidate && candidate.length > 0) {
          this.telegraphs.push({
            id: this.nextId++,
            kind: 'mirage_blackhole',
            tiles: candidate,
            remaining: def.blackholeTelegraph,
            duration: def.blackholeTelegraph,
            hazardDuration: def.blackholeDuration,
            ownerId: en.id,
          });
          this.emit('boss_telegraph', { kind: 'mirage_blackhole', tiles: candidate, ownerId: en.id });
          this.pushLog('boss', `预警：蜃楼将在 (${candidate[0].x},${candidate[0].z}) 生成「伪路由黑洞」！`);
        }
        en.abilityCooldown = def.blackholeInterval;
      }
      if (en.phase >= 2 && en.secondaryCooldown <= 0) {
        // Route Storm strips shields and damages towers in radius
        this.emit('boss_route_storm', { x: en.x, z: en.z, radius: def.stormRadius });
        for (const t of this.towers) {
          if (t.dead) continue;
          if (Math.hypot(t.x - en.x, t.z - en.z) <= def.stormRadius) {
            if (t.shield > 0) t.shield = Math.max(0, t.shield * 0.25 - 60);
            this.damageTower(t, def.stormDamage, { fromX: en.x, fromZ: en.z, attacker: en });
          }
        }
        en.secondaryCooldown = def.stormInterval;
      }
    }

    // --- BOSS 3: 蛰影 (Shadow) ---
    if (en.type === 'boss_shadow') {
      if (en.phase === 1 && hpRatio <= def.phase2HpRatio) {
        en.phase = 2;
        en.cloaked = false;
        en.armor = def.phase2Armor;
        this.emit('boss_phase', { enemy: en, phase: 2, label: '提权强化' });
        this.pushLog('boss', '蛰影进入二阶段【提权】：解除潜伏，重甲展开并释放伪装木马！');
        this._spawnBossMinions(en, 'trojan', 2);
        en.secondaryCooldown = def.trojanSpawnInterval;
      } else if (en.phase < 3 && hpRatio <= def.phase3HpRatio) {
        en.phase = 3;
        en.cloaked = false;
        en.armor = def.phase2Armor;
        this.emit('boss_phase', { enemy: en, phase: 3, label: '破坏锁环' });
        this.pushLog('boss', '蛰影进入三阶段【破坏】：正在锁定前方运维环路段！');
        this.triggerShadowRingLock(en);
        en.abilityCooldown = def.lockInterval;
      }

      if (en.phase >= 2 && en.secondaryCooldown <= 0) {
        this._spawnBossMinions(en, 'trojan', 2);
        en.secondaryCooldown = def.trojanSpawnInterval;
      }
      if (en.phase >= 3 && en.abilityCooldown <= 0) {
        this.triggerShadowRingLock(en);
        en.abilityCooldown = def.lockInterval;
      }
    }
  }

  triggerShadowRingLock(bossEnemy, preferredTiles = null) {
    const def = ENEMY_DEFS.boss_shadow;
    let tiles = null;
    if (preferredTiles) {
      const keys = preferredTiles.map((c) => tileKey(c.x, c.z));
      const keySet = new Set(keys);
      const outsideEnemies = this.enemies.filter(
        (e) => !e.dead && !e.flying && !keySet.has(tileKey(Math.round(e.x), Math.round(e.z)))
      );
      const check = validateConnectivity(this.map, this.buildBlockedSet(keys), this.buildDowngradedSet(), outsideEnemies);
      if (check.valid) tiles = preferredTiles;
    }
    if (!tiles) {
      tiles = this._pickNonSealingForwardTiles(bossEnemy, 2) || this._pickNonSealingForwardTiles(bossEnemy, 1);
    }
    if (!tiles || tiles.length === 0) return false;

    this.telegraphs.push({
      id: this.nextId++,
      kind: 'shadow_lock',
      tiles,
      remaining: def.lockTelegraph,
      duration: def.lockTelegraph,
      hazardDuration: def.lockDuration,
      ownerId: bossEnemy.id,
    });
    this.emit('boss_telegraph', { kind: 'shadow_lock', tiles, ownerId: bossEnemy.id });
    this.pushLog('boss', `高危预警：蛰影将在 ${def.lockTelegraph.toFixed(1)}s 后锁死前方运维环路段！`);
    return true;
  }

  _pickNonSealingForwardTiles(boss, count = 1) {
    // Walk ahead along flowField from boss position and pick `count` contiguous link tiles that don't seal any entry or enemy
    const forward = [];
    let cx = Math.round(boss.x);
    let cz = Math.round(boss.z);
    for (let step = 0; step < 8; step++) {
      const nxt = this.flowField?.nextCell?.[cz]?.[cx];
      if (!nxt) break;
      cx = nxt.x;
      cz = nxt.z;
      const tt = this.getTile(cx, cz);
      if (step >= 1 && (tt === TILE.LINK || tt === TILE.OLD_LINK)) {
        // Avoid placing directly on top of a tower or an active ground enemy
        const occupied =
          this.getTowerAt(cx, cz) ||
          this.enemies.some((e) => !e.dead && !e.flying && Math.hypot(e.x - cx, e.z - cz) < 0.75);
        if (!occupied) forward.push({ x: cx, z: cz });
      }
    }

    // Try contiguous slices of size `count`
    for (let i = 0; i <= forward.length - count; i++) {
      const slice = forward.slice(i, i + count);
      const keys = slice.map((c) => tileKey(c.x, c.z));
      const check = validateConnectivity(this.map, this.buildBlockedSet(keys), this.buildDowngradedSet(), this.enemies);
      if (check.valid) return slice;
    }

    // Fallback: search any safe link tile on map near boss
    const candidates = [];
    for (let z = 1; z < this.map.rows - 1; z++) {
      for (let x = 1; x < this.map.cols - 1; x++) {
        const tt = this.getTile(x, z);
        if (tt !== TILE.LINK && tt !== TILE.OLD_LINK) continue;
        if (this.getTowerAt(x, z)) continue;
        if (this.enemies.some((e) => !e.dead && !e.flying && Math.hypot(e.x - x, e.z - z) < 0.85)) continue;
        candidates.push({ x, z, d: Math.hypot(x - boss.x, z - boss.z) });
      }
    }
    candidates.sort((a, b) => a.d - b.d);
    for (const c of candidates) {
      const check = validateConnectivity(
        this.map,
        this.buildBlockedSet([tileKey(c.x, c.z)]),
        this.buildDowngradedSet(),
        this.enemies
      );
      if (check.valid) return [{ x: c.x, z: c.z }];
    }
    return null;
  }

  _spawnBossMinions(boss, type, count) {
    for (let i = 0; i < count; i++) {
      const ox = (i - (count - 1) / 2) * 0.28;
      const m = this.spawnEnemy(type, boss.entryId, { x: boss.x + ox * 0.4, z: boss.z }, { hasSplit: true });
      if (m) {
        m.targetCell = boss.targetCell ? { ...boss.targetCell } : null;
      }
    }
    this.emit('boss_summon', { x: boss.x, z: boss.z, type, count });
  }

  _castPackerShield(packer, def) {
    const targets = [];
    for (const ally of this.enemies) {
      if (ally.dead || ally.flying) continue;
      if (Math.hypot(ally.x - packer.x, ally.z - packer.z) <= def.shieldRadius) {
        targets.push(ally);
      }
    }
    targets.sort((a, b) => a.shield - b.shield);
    const chosen = targets.slice(0, def.shieldMaxTargets);
    if (chosen.length === 0) return;
    for (const ally of chosen) {
      ally.shield = Math.max(ally.shield, def.shieldAmount);
      ally.maxShield = Math.max(ally.maxShield, ally.shield);
    }
    this.emit('packer_shield', {
      fromX: packer.x,
      fromZ: packer.z,
      targets: chosen.map((c) => ({ id: c.id, x: c.x, z: c.z })),
    });
  }

  _findRansomTarget(en, range) {
    let bestHoneypot = null;
    let bestHpDist = Infinity;
    let bestAny = null;
    let bestAnyDist = Infinity;

    for (const t of this.towers) {
      if (t.dead) continue;
      const d = Math.hypot(t.x - en.x, t.z - en.z);
      const effectiveRange = t.type === 'honeypot'
        ? Math.max(range, this._getHoneypotTauntRange(t))
        : range;
      if (d > effectiveRange) continue;
      if (t.type === 'honeypot') {
        if (d < bestHpDist) {
          bestHpDist = d;
          bestHoneypot = t;
        }
      } else if (d <= range && d < bestAnyDist) {
        bestAnyDist = d;
        bestAny = t;
      }
    }
    return bestHoneypot || bestAny;
  }

  _getHoneypotTauntRange(t) {
    const def = TOWER_DEFS.honeypot;
    if (t.level >= 2 && t.branch) return def.branches[t.branch].tauntRange;
    return def.tauntRange;
  }

  _onEnemyReachExit(en, def) {
    en.dead = true;
    en.reachedExit = true;
    this._releaseEnemyFromBlock(en);
    const dmg = def.coreDamage || 1;
    this.coreHp = Math.max(0, this.coreHp - dmg);
    this.stats.coreDamageTaken += dmg;
    this.emit('core_hit', { x: en.x, z: en.z, damage: dmg, enemyName: en.name });
    this.pushLog('alert', `中枢受侵：${en.name} 突破防线，中枢完整度 -${dmg}（剩余 ${this.coreHp}/${this.maxCoreHp}）`);
    if (this.coreHp <= 0 && !this.isDemo) {
      this.status = 'defeat';
      this.emit('defeat', { stats: this.stats });
    }
  }

  _releaseEnemyFromBlock(en) {
    en.blockedByTowerId = null;
  }

  // =========================================================================
  // TOWERS UPDATE (Detection, Attacking, Healing, Passive Shields)
  // =========================================================================

  _updateTowers(dt) {
    for (const t of this.towers) {
      if (t.dead) continue;
      const def = TOWER_DEFS[t.type];
      if (t.recoil > 0) t.recoil = Math.max(0, t.recoil - dt * 4.5);
      if (t.hitFlash > 0) t.hitFlash = Math.max(0, t.hitFlash - dt * 3.8);
      if (t.skillCooldown > 0) t.skillCooldown = Math.max(0, t.skillCooldown - dt);
      if (t.shieldTimer > 0) {
        t.shieldTimer -= dt;
        if (t.shieldTimer <= 0) t.shield = 0;
      }
      if (t.encryptTimer > 0) {
        t.encryptTimer = Math.max(0, t.encryptTimer - dt);
      }

      t.healLinks = [];

      // Encrypted towers cannot attack, heal, scan-attack, or pulse (still block & isolate!)
      if (t.encryptTimer > 0) continue;

      if (t.attackCooldown > 0) t.attackCooldown -= dt;

      // Honeypot Branch A periodic self-shield
      if (t.type === 'honeypot' && t.branch === 'A') {
        const b = def.branches.A;
        t.autoShieldCooldown -= dt;
        if (t.autoShieldCooldown <= 0) {
          t.shield = Math.max(t.shield, b.autoShieldAmount);
          t.shieldTimer = Math.max(t.shieldTimer, 6.0);
          t.autoShieldCooldown = b.autoShieldInterval;
          this.emit('tower_self_shield', { towerId: t.id, x: t.x, z: t.z });
        }
      }

      // Sandbox continuous reveal sweep
      if (t.type === 'sandbox') {
        const detectR = t.level >= 2 ? def.lv2.detectRange : def.detectRange;
        for (const en of this.enemies) {
          if (en.dead || en.flying) continue;
          if (Math.hypot(en.x - t.x, en.z - t.z) <= detectR) {
            if (en.disguised) this._revealEnemy(en, '沙箱深度扫描显形');
            if (en.cloaked) en.revealedTempTimer = Math.max(en.revealedTempTimer, 0.6);
          }
        }
      }

      // Firewall Lv2 DPI Pulse Wave
      if (t.type === 'firewall' && t.level >= 2) {
        t.pulseCooldown -= dt;
        if (t.pulseCooldown <= 0) {
          const hitList = this.enemies.filter(
            (e) => !e.dead && !e.flying && Math.hypot(e.x - t.x, e.z - t.z) <= def.lv2.range + 0.35
          );
          if (hitList.length > 0) {
            t.pulseCooldown = def.lv2.pulseInterval;
            t.recoil = 0.85;
            this.emit('aoe_pulse', { kind: 'firewall_dpi', x: t.x, z: t.z, radius: def.lv2.range + 0.35 });
            for (const e of hitList) {
              if (e.shield > 0) e.shield = Math.max(0, e.shield * (1 - def.lv2.shieldStrip));
              this.damageEnemy(e, def.lv2.pulseDamage, { sourceTower: t });
            }
          }
        }
      }

      if (t.attackCooldown > 0) continue;

      // Dispatch per tower role
      if (t.type === 'repair') {
        this._towerRepairStep(t, def);
      } else if (t.type === 'sandbox') {
        this._towerSandboxAttack(t, def);
      } else if (t.type === 'interceptor') {
        this._towerInterceptorAttack(t, def);
      } else if (t.type === 'firewall' || t.type === 'honeypot') {
        this._towerFrontlineAttack(t, def);
      }
    }
  }

  _towerRepairStep(t, def) {
    const isLv2 = t.level >= 2;
    const range = isLv2 ? def.lv2.range : def.range;
    const maxTargets = isLv2 ? def.lv2.healTargets : def.healTargets;
    const healAmt = isLv2 ? def.lv2.healAmount : def.healAmount;
    const interval = isLv2 ? def.lv2.attackInterval : def.attackInterval;

    const injured = this.towers
      .filter((ally) => !ally.dead && ally.id !== t.id && ally.hp < ally.maxHp - 0.5 && Math.hypot(ally.x - t.x, ally.z - t.z) <= range)
      .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);

    if (injured.length === 0) return;

    const chosen = injured.slice(0, maxTargets);
    for (const ally of chosen) {
      const actual = Math.min(ally.maxHp - ally.hp, healAmt);
      ally.hp = Math.min(ally.maxHp, ally.hp + healAmt);
      this.stats.healsDone += actual;
      t.healLinks.push({ towerId: ally.id, x: ally.x, z: ally.z });
      this.emit('heal_beam', {
        fromX: t.x,
        fromZ: t.z,
        toX: ally.x,
        toZ: ally.z,
        toOnNode: ally.onNode,
        amount: Math.round(actual),
      });
    }
    t.aimYaw = Math.atan2(chosen[0].x - t.x, chosen[0].z - t.z);
    t.recoil = 0.55;
    t.attackCooldown = interval;
  }

  _towerSandboxAttack(t, def) {
    const isLv2 = t.level >= 2;
    const range = isLv2 ? def.lv2.range : def.range;
    const damage = isLv2 ? def.lv2.damage : def.damage;
    const interval = isLv2 ? def.lv2.attackInterval : def.attackInterval;

    const targets = this.enemies.filter((e) => !e.dead && !e.flying && Math.hypot(e.x - t.x, e.z - t.z) <= range);
    if (targets.length === 0) return;

    t.recoil = 0.9;
    t.attackCooldown = interval;
    this.emit('aoe_pulse', { kind: 'sandbox', x: t.x, z: t.z, radius: range, lv2: isLv2 });

    for (const e of targets) {
      if (e.disguised) this._revealEnemy(e, '沙箱震荡显形');
      if (isLv2) e.vulnTimer = Math.max(e.vulnTimer, def.lv2.vulnDuration);
      this.damageEnemy(e, damage, {
        sourceTower: t,
        shieldBonus: isLv2 ? def.lv2.shieldBonus : 0,
      });
    }
  }

  isEnemyInInterceptorSector(tower, enemy) {
    const def = TOWER_DEFS.interceptor;
    const br = tower.branch ? def.branches[tower.branch] : null;
    const fwd = br?.rangeForward ?? def.rangeForward;
    const side = br?.rangeSide ?? def.rangeSide;
    const back = def.rangeBack;

    const dv = DIR_VECTORS[tower.dir];
    const rx = enemy.x - tower.x;
    const rz = enemy.z - tower.z;
    const along = rx * dv.dx + rz * dv.dz;
    const perp = Math.abs(rx * -dv.dz + rz * dv.dx);
    return along >= -back && along <= fwd && perp <= side;
  }

  _isTargetableSingle(en) {
    if (en.disguised) return false;
    if (en.cloaked && en.revealedTempTimer <= 0) return false;
    return true;
  }

  _enemyRemainingDist(en) {
    if (en.flying && en.flyTarget) {
      return Math.hypot(en.flyTarget.x - en.x, en.flyTarget.z - en.z);
    }
    const gx = Math.max(0, Math.min(this.map.cols - 1, Math.round(en.x)));
    const gz = Math.max(0, Math.min(this.map.rows - 1, Math.round(en.z)));
    const d = this.flowField?.dist?.[gz]?.[gx];
    return Number.isFinite(d) ? d : 999;
  }

  _towerInterceptorAttack(t, def) {
    const br = t.branch ? def.branches[t.branch] : null;
    const damage = br?.damage ?? def.damage;
    const interval = br?.attackInterval ?? def.attackInterval;

    const candidates = this.enemies.filter(
      (e) => !e.dead && this._isTargetableSingle(e) && this.isEnemyInInterceptorSector(t, e)
    );
    if (candidates.length === 0) return;

    // Sort: Branch B prioritizes flying Rogue APs first, otherwise closest to exit (§2.8.1)
    candidates.sort((a, b) => {
      if (br?.prioritizeAir && a.flying !== b.flying) return a.flying ? -1 : 1;
      return this._enemyRemainingDist(a) - this._enemyRemainingDist(b);
    });

    const primary = candidates[0];
    t.aimYaw = Math.atan2(primary.x - t.x, primary.z - t.z);
    t.recoil = 1.0;
    t.attackCooldown = interval;

    if (t.branch === 'A') {
      // Piercing Railgun: fires straight ray through primary, piercing up to 3 enemies (can even clip disguised Trojans -> payload risk!)
      const dx = primary.x - t.x;
      const dz = primary.z - t.z;
      const len = Math.max(0.01, Math.hypot(dx, dz));
      const ux = dx / len;
      const uz = dz / len;
      const maxRay = br.rangeForward + 0.8;

      const lineHits = [];
      for (const e of this.enemies) {
        if (e.dead) continue;
        const ex = e.x - t.x;
        const ez = e.z - t.z;
        const proj = ex * ux + ez * uz;
        if (proj < -0.2 || proj > maxRay) continue;
        const perp = Math.abs(ex * -uz + ez * ux);
        if (perp <= 0.62) {
          lineHits.push({ enemy: e, proj });
        }
      }
      lineHits.sort((a, b) => a.proj - b.proj);
      const pierced = lineHits.slice(0, br.pierceCount);
      const endDist = pierced.length > 0 ? Math.max(len, pierced[pierced.length - 1].proj + 0.4) : len + 0.6;

      this.emit('beam_shot', {
        kind: 'pierce_rail',
        fromX: t.x,
        fromY: 1.35,
        fromZ: t.z,
        toX: t.x + ux * endDist,
        toY: primary.flying ? 2.35 : 0.45,
        toZ: t.z + uz * endDist,
      });

      for (const item of pierced) {
        const hasArmorOrShield = item.enemy.shield > 0 || item.enemy.armor >= 8;
        const bonus = hasArmorOrShield ? 1 + br.armorBonus : 1;
        this.damageEnemy(item.enemy, damage * bonus, { sourceTower: t, armorPierce: 0.45 });
      }
    } else if (t.branch === 'B') {
      // Suppression Array: rapid cryo-bolt slows & disrupts Ransomware cadence
      this.emit('beam_shot', {
        kind: 'suppress_bolt',
        fromX: t.x,
        fromY: 1.32,
        fromZ: t.z,
        toX: primary.x,
        toY: primary.flying ? 2.35 : 0.45,
        toZ: primary.z,
      });
      primary.slowFactor = Math.min(primary.slowFactor, br.slowFactor);
      primary.slowTimer = Math.max(primary.slowTimer, br.slowDuration);
      if (primary.type === 'ransom') {
        primary.attackCooldown = Math.min(2.6, primary.attackCooldown + 0.35);
      }
      this.damageEnemy(primary, damage, { sourceTower: t });
    } else {
      // Base Lv1 Interceptor rail shot
      this.emit('beam_shot', {
        kind: 'rail_shot',
        fromX: t.x,
        fromY: 1.28,
        fromZ: t.z,
        toX: primary.x,
        toY: primary.flying ? 2.35 : 0.45,
        toZ: primary.z,
      });
      this.damageEnemy(primary, damage, { sourceTower: t });
    }
  }

  _towerFrontlineAttack(t, def) {
    const isLv2 = t.level >= 2;
    const br = t.branch ? def.branches[t.branch] : null;
    const range = br?.range ?? (isLv2 && def.lv2?.range ? def.lv2.range : def.range);
    const damage = br?.damage ?? (isLv2 && def.lv2?.damage ? def.lv2.damage : def.damage);
    const interval = isLv2 && def.lv2?.attackInterval ? def.lv2.attackInterval : def.attackInterval;

    // Prefer enemies blocked by this tower first, then ground enemies within range closest to exit
    const candidates = this.enemies.filter(
      (e) => !e.dead && !e.flying && Math.hypot(e.x - t.x, e.z - t.z) <= range
    );
    if (candidates.length === 0) return;

    candidates.sort((a, b) => {
      const aBlk = a.blockedByTowerId === t.id ? 0 : 1;
      const bBlk = b.blockedByTowerId === t.id ? 0 : 1;
      if (aBlk !== bBlk) return aBlk - bBlk;
      return this._enemyRemainingDist(a) - this._enemyRemainingDist(b);
    });

    const target = candidates[0];
    t.aimYaw = Math.atan2(target.x - t.x, target.z - t.z);
    t.recoil = 0.75;
    t.attackCooldown = interval;
    this.emit('beam_shot', {
      kind: t.type === 'firewall' ? 'firewall_arc' : 'honeypot_zap',
      fromX: t.x,
      fromY: 0.75,
      fromZ: t.z,
      toX: target.x,
      toY: 0.4,
      toZ: target.z,
    });
    this.damageEnemy(target, damage, { sourceTower: t });
  }

  // =========================================================================
  // DAMAGE, STATUS & DEATH RESOLUTION
  // =========================================================================

  _revealEnemy(en, reason = '') {
    if (!en.disguised && !en.cloaked) return;
    if (en.disguised) {
      en.disguised = false;
      this.emit('enemy_revealed', { enemyId: en.id, x: en.x, z: en.z, reason });
    }
  }

  damageEnemy(en, rawDamage, opts = {}) {
    if (en.dead || rawDamage <= 0) return;
    let dmg = rawDamage;
    if (en.vulnTimer > 0) dmg *= 1.2;

    // Shield absorbs first
    if (en.shield > 0) {
      const shieldDmg = dmg * (1 + (opts.shieldBonus || 0));
      if (en.shield >= shieldDmg) {
        en.shield -= shieldDmg;
        if (!opts.silent) {
          this.emit('hit_spark', { x: en.x, y: en.y + 0.45, z: en.z, color: '#fde047' });
        }
        return;
      } else {
        const overflowRatio = 1 - en.shield / shieldDmg;
        en.shield = 0;
        dmg *= overflowRatio;
      }
    }

    const effArmor = en.armor * (1 - (opts.armorPierce || 0));
    const finalDmg = Math.max(dmg * 0.22, dmg - effArmor);
    en.hp -= finalDmg;
    en.hitFlash = 1.0;

    if (opts.sourceTower) {
      opts.sourceTower.damageDealt += finalDmg;
    }
    if (!opts.silent) {
      this.emit('hit_spark', { x: en.x, y: en.y + 0.4, z: en.z, color: '#fb7185' });
    }

    if (en.hp <= 0) {
      this._killEnemy(en, opts.sourceTower);
    }
  }

  _killEnemy(en, killerTower = null) {
    if (en.dead) return;
    en.dead = true;
    const def = ENEMY_DEFS[en.type];
    this._releaseEnemyFromBlock(en);

    // Trojan killed WHILE STILL DISGUISED detonates hidden payload! (§2.5.3)
    if (en.type === 'trojan' && en.disguised) {
      this.emit('trojan_payload_blast', { x: en.x, z: en.z, radius: def.hiddenBlastRadius });
      this.pushLog('alert', `警告：未显形木马被波及消灭，引爆隐藏载荷损伤附近设备！`);
      for (const t of this.towers) {
        if (t.dead) continue;
        if (Math.hypot(t.x - en.x, t.z - en.z) <= def.hiddenBlastRadius) {
          this.damageTower(t, def.hiddenBlastDamage, { fromX: en.x, fromZ: en.z });
        }
      }
    }

    // Rewards
    const cReward = def.bountyCompute || 0;
    let iReward = def.bountyIntel || 0;

    // Honeypot Branch B bonus Intel if killed while trapped
    if (en.trappedTimer > 0 && en.trappedByTowerId) {
      const hpTower = this.towers.find((t) => t.id === en.trappedByTowerId && !t.dead);
      if (hpTower && hpTower.type === 'honeypot' && hpTower.branch === 'B') {
        iReward += TOWER_DEFS.honeypot.branches.B.intelOnTrappedKill;
      }
    }

    this.compute += cReward;
    this.intel += iReward;
    this.stats.computeEarned += cReward;
    this.stats.intelEarned += iReward;
    this.stats.kills++;
    if (en.isBoss) this.stats.bossKills++;
    if (killerTower) killerTower.kills++;

    this.emit('enemy_killed', {
      enemyId: en.id,
      type: en.type,
      isBoss: en.isBoss,
      x: en.x,
      y: en.y,
      z: en.z,
      compute: cReward,
      intel: iReward,
    });
    if (en.isBoss) {
      this.pushLog('success', `主脑威胁「${en.name}」已被彻底清除！`);
    }
  }

  damageTower(tower, rawDamage, opts = {}) {
    if (tower.dead || rawDamage <= 0) return;
    const def = TOWER_DEFS[tower.type];

    // Air-Gap Lv2 ram resist
    let dmg = rawDamage;
    if (opts.isRam && tower.type === 'airgap' && tower.level >= 2) {
      dmg *= 1 - (def.lv2.ramResist || 0);
    }

    // Armor mitigation
    dmg = Math.max(dmg * 0.25, dmg - (tower.armor || 0));

    // Shield absorbs first
    if (tower.shield > 0) {
      if (tower.shield >= dmg) {
        tower.shield -= dmg;
        this.stats.damageBlocked += dmg;
        this.emit('tower_hit', { towerId: tower.id, x: tower.x, z: tower.z, shielded: true, amount: Math.round(dmg) });
        dmg = 0;
      } else {
        this.stats.damageBlocked += tower.shield;
        dmg -= tower.shield;
        tower.shield = 0;
      }
    }

    if (dmg > 0) {
      tower.hp -= dmg;
      tower.hitFlash = 1.0;
      this.emit('tower_hit', {
        towerId: tower.id,
        x: tower.x,
        z: tower.z,
        fromX: opts.fromX,
        fromZ: opts.fromZ,
        shielded: false,
        amount: Math.round(dmg),
      });
    }

    // Honeypot Branch B counter-discharge retaliation
    if (tower.type === 'honeypot' && tower.branch === 'B' && tower.encryptTimer <= 0 && opts.attacker && !opts.attacker.dead) {
      const retDmg = TOWER_DEFS.honeypot.branches.B.retaliateDamage;
      this.emit('beam_shot', {
        kind: 'honeypot_counter',
        fromX: tower.x,
        fromY: 0.85,
        fromZ: tower.z,
        toX: opts.attacker.x,
        toY: 0.45,
        toZ: opts.attacker.z,
      });
      this.damageEnemy(opts.attacker, retDmg, { sourceTower: tower });
    }

    // Encryption application (Honeypot is IMMUNE!)
    if (opts.encrypt && opts.encrypt > 0) {
      if (def.immuneEncrypt) {
        this.emit('encrypt_immune', { x: tower.x, z: tower.z });
      } else {
        const wasEncrypted = tower.encryptTimer > 0;
        tower.encryptTimer = Math.max(tower.encryptTimer, opts.encrypt);
        this.emit('tower_encrypted', { towerId: tower.id, x: tower.x, z: tower.z });
        if (!wasEncrypted) {
          this.pushLog('warn', `${tower.name} 遭勒索加密，火力与技能暂时瘫痪！`);
        }
      }
    }

    if (tower.hp <= 0) {
      this._destroyTower(tower);
    }
  }

  _destroyTower(tower) {
    if (tower.dead) return;
    tower.dead = true;
    tower.hp = 0;
    this.stats.towersLost++;
    this._releaseEnemiesBlockedBy(tower.id);
    this.emit('tower_destroyed', { tower });

    const def = TOWER_DEFS[tower.type];
    if (tower.onNode && def.isolatesNode) {
      const k = tileKey(tower.x, tower.z);
      this.nodeCooldowns.set(k, REISOLATE_COOLDOWN);
      const nodeMeta = this.getNodeMeta(tower.x, tower.z);
      this.emit('node_bypassed', { x: tower.x, z: tower.z, node: nodeMeta, destroyed: true });
      this.pushLog('alert', `${nodeMeta?.name || '节点'} 上的 ${tower.name} 已被击毁，节点旁路直通！`);
      this.recomputeRoutes(true, `${nodeMeta?.name || '节点'} 防线被突破`);
    } else {
      this.pushLog('alert', `设备损失：${tower.name} (${tower.x},${tower.z}) 已被摧毁！`);
    }
  }

  _cleanupAndCheckOutcome() {
    this.towers = this.towers.filter((t) => !t.dead);
    this.enemies = this.enemies.filter((e) => !e.dead);
  }
}
