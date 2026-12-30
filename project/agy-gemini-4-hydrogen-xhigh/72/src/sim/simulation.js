import { TOWER_CATALOG, ENEMY_CATALOG, ITEM_CATALOG } from '../data/catalog.js';
import { getMapById } from '../data/maps.js';
import { DeterministicRNG } from './rng.js';
import {
  tileKey,
  isBaseWalkableChar,
  getTileSpeed,
  findShortestPathToExits,
  findShortestPathToTarget,
  computeAllEntryRoutes,
  evaluateBlockConnectivity,
} from './pathfinding.js';

export const FIXED_DT = 1 / 60;
const NODE_RESYNC_COOLDOWN = 8.0;
const INTEL_HOLD_INTERVAL = 3.0;
const INTEL_HOLD_AMOUNT = 2;
const REFUND_COMPUTE_RATIO = 0.65;

export class GameSimulation {
  constructor(mapId = 'intranet', seed = 0x72a1c9f3) {
    this.rng = new DeterministicRNG(seed);
    this.loadMap(mapId, seed);
  }

  loadMap(mapId, seed = 0x72a1c9f3) {
    this.map = getMapById(mapId);
    this.rng.setSeed(seed);
    this.simTime = 0;
    this.tickCount = 0;
    this.paused = false;
    this.speedMultiplier = 1;
    this.isDemo = false;

    this.compute = this.map.initialCompute;
    this.intel = this.map.initialIntel;
    this.integrity = this.map.initialIntegrity;
    this.maxIntegrity = this.map.initialIntegrity;

    this.waveIndex = 0;
    this.totalWaves = this.map.waves.length;
    this.waveState = 'prep'; // 'prep' | 'active' | 'victory' | 'defeat'
    this.waveTimer = 0.35; // 立即开启首波接入，页面打开即可见活体流量与入侵先遣
    this.spawnQueue = [];
    this.computeRegenTimer = 0;

    this.nextEntityId = 1;
    this.towers = [];
    this.enemies = [];
    this.projectiles = [];
    this.vfx = [];
    this.floatingTexts = [];
    this.downgradeZones = [];
    this.bossHazards = [];
    this.bossWarnings = [];
    this.ambientPackets = [];
    this.soundEvents = [];
    this.logs = [];
    this.itemCooldowns = { isolator: 0, downgrade: 0, restore: 0 };

    this.nodeStates = new Map();
    for (const [key, meta] of Object.entries(this.map.nodes)) {
      const [nx, nz] = key.split(',').map(Number);
      this.nodeStates.set(key, {
        key,
        x: nx,
        z: nz,
        id: meta.id,
        name: meta.name,
        desc: meta.desc,
        isolatedBy: null, // 'tower' | 'isolator' | null
        towerId: null,
        isolatorHp: 0,
        isolatorMaxHp: 0,
        isolatorTimer: 0,
        isolatorMaxTimer: 0,
        resyncCooldown: 0,
        intelTimer: 0,
      });
    }

    this.stats = {
      kills: 0,
      damageDealt: 0,
      towersBuilt: 0,
      towersLost: 0,
      reroutesTriggered: 0,
      intelEarned: 0,
      computeSpent: 0,
      nodesBroken: 0,
    };

    this.blockedSet = new Set();
    this.downgradeSet = new Set();
    this.routesByEntry = {};
    this.rebuildSpatialSetsAndRoutes(false);

    // 预生成少量正常业务流量粒子让网络立即可见动态流向
    this.ambientSpawnTimer = 0.2;
    for (let i = 0; i < 8; i++) {
      this.spawnAmbientPacket(true);
    }

    this.pushLog('系统', `守护进程已接入「${this.map.name}」，拓扑节点 ${this.nodeStates.size} 处就绪。`);
  }

  pushLog(tag, message) {
    const mins = Math.floor(this.simTime / 60);
    const secs = Math.floor(this.simTime % 60);
    const stamp = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    this.logs.unshift({ id: this.nextEntityId++, stamp, tag, message });
    if (this.logs.length > 40) this.logs.length = 40;
  }

  emitSound(event, x = 8, z = 5, extra = null) {
    this.soundEvents.push({ event, x, z, extra });
  }

  spawnFloatingText(x, y, z, text, color = '#e2e8f0') {
    this.floatingTexts.push({
      id: this.nextEntityId++,
      x,
      y,
      z,
      text,
      color,
      timer: 1.15,
      maxTimer: 1.15,
    });
  }

  spawnVfx(kind, x, y, z, maxRadius = 1.2, maxTimer = 0.45, color = '#38bdf8', extra = null) {
    this.vfx.push({
      id: this.nextEntityId++,
      kind,
      x,
      y,
      z,
      radius: 0.1,
      maxRadius,
      timer: maxTimer,
      maxTimer,
      color,
      extra,
    });
  }

  getTileChar(x, z) {
    if (x < 0 || z < 0 || x >= this.map.cols || z >= this.map.rows) return '.';
    return this.map.grid[z][x];
  }

  getTowerAt(x, z) {
    return this.towers.find((t) => t.alive && t.x === x && t.z === z) || null;
  }

  getTowerById(id) {
    return this.towers.find((t) => t.alive && t.id === id) || null;
  }

  rebuildSpatialSetsAndRoutes(rerouteLiveEnemies = true) {
    this.blockedSet.clear();
    for (const ns of this.nodeStates.values()) {
      if (ns.isolatedBy) this.blockedSet.add(ns.key);
    }
    for (const h of this.bossHazards) {
      this.blockedSet.add(tileKey(h.x, h.z));
    }

    this.downgradeSet.clear();
    for (const dz of this.downgradeZones) {
      const rCeil = Math.ceil(dz.radius);
      for (let gz = Math.max(0, Math.floor(dz.z - rCeil)); gz <= Math.min(this.map.rows - 1, Math.ceil(dz.z + rCeil)); gz++) {
        for (let gx = Math.max(0, Math.floor(dz.x - rCeil)); gx <= Math.min(this.map.cols - 1, Math.ceil(dz.x + rCeil)); gx++) {
          if (Math.hypot(gx - dz.x, gz - dz.z) <= dz.radius + 0.15) {
            if (isBaseWalkableChar(this.getTileChar(gx, gz))) {
              this.downgradeSet.add(tileKey(gx, gz));
            }
          }
        }
      }
    }

    this.routesByEntry = computeAllEntryRoutes(this.map, this.blockedSet, this.downgradeSet);

    if (rerouteLiveEnemies) {
      this.rerouteAllGroundEnemies();
    }
  }

  rerouteAllGroundEnemies() {
    for (const enemy of this.enemies) {
      if (!enemy.alive || enemy.flying) continue;
      const cx = Math.max(0, Math.min(this.map.cols - 1, Math.round(enemy.x)));
      const cz = Math.max(0, Math.min(this.map.rows - 1, Math.round(enemy.z)));
      const curKey = tileKey(cx, cz);

      // 若地面单位恰巧处在刚被隔离/封堵的格子内部，平滑推向相邻的可通行安全格，避免穿墙或瞬移
      if (this.blockedSet.has(curKey)) {
        const dirs = [
          { dx: 0, dz: 1 },
          { dx: 1, dz: 0 },
          { dx: -1, dz: 0 },
          { dx: 0, dz: -1 },
        ];
        let best = null;
        let bestDist = Infinity;
        for (const d of dirs) {
          const nx = cx + d.dx;
          const nz = cz + d.dz;
          if (getTileSpeed(this.map, nx, nz, this.blockedSet, this.downgradeSet) > 0) {
            const check = findShortestPathToExits(this.map, nx, nz, this.blockedSet, this.downgradeSet);
            if (check.reachable) {
              const dist = Math.hypot(enemy.x - nx, enemy.z - nz);
              if (dist < bestDist) {
                bestDist = dist;
                best = { x: nx, z: nz, check };
              }
            }
          }
        }
        if (best) {
          enemy.x = enemy.x * 0.4 + best.x * 0.6;
          enemy.z = enemy.z * 0.4 + best.z * 0.6;
          enemy.path = best.check.path;
          enemy.pathIdx = 0;
          enemy.targetExitKey = best.check.exitKey;
          enemy.bashedNodeKey = null;
          continue;
        }
      }

      // 洪泛团如果正在冲向某个仍然处于隔离状态的节点，检查是否继续保持该节点目标
      if (enemy.type === 'flood' && enemy.bashedNodeKey) {
        const ns = this.nodeStates.get(enemy.bashedNodeKey);
        if (ns && ns.isolatedBy) {
          const adj = this.findReachableAdjacentToNode(cx, cz, ns.x, ns.z);
          if (adj) {
            enemy.path = adj.path;
            enemy.pathIdx = 0;
            continue;
          }
        }
        enemy.bashedNodeKey = null;
      }

      const res = findShortestPathToExits(this.map, cx, cz, this.blockedSet, this.downgradeSet);
      if (res.reachable) {
        enemy.path = res.path;
        enemy.targetExitKey = res.exitKey;
        // 如果已越过当前格中心朝向下一格，跳过 path[0] 防止回折抖动
        if (res.path.length > 1 && Math.hypot(enemy.x - res.path[0].x, enemy.z - res.path[0].z) < 0.22) {
          enemy.pathIdx = 1;
        } else {
          enemy.pathIdx = 0;
        }
      }
    }
  }

  findReachableAdjacentToNode(startX, startZ, nodeX, nodeZ) {
    const dirs = [
      { dx: 0, dz: -1 },
      { dx: 1, dz: 0 },
      { dx: 0, dz: 1 },
      { dx: -1, dz: 0 },
    ];
    let best = null;
    for (const d of dirs) {
      const tx = nodeX + d.dx;
      const tz = nodeZ + d.dz;
      const res = findShortestPathToTarget(this.map, startX, startZ, tx, tz, this.blockedSet, this.downgradeSet);
      if (res && (!best || res.cost < best.cost)) {
        best = res;
      }
    }
    return best;
  }

  previewTowerPlacement(type, x, z) {
    const def = TOWER_CATALOG[type];
    if (!def) return { ok: false, reason: '未知防御设备' };
    if (x < 0 || z < 0 || x >= this.map.cols || z >= this.map.rows) {
      return { ok: false, reason: '超出防区边界' };
    }
    const ch = this.getTileChar(x, z);
    const existing = this.getTowerAt(x, z);
    if (existing) {
      return { ok: false, reason: '该位置已部署设备' };
    }
    const key = tileKey(x, z);
    if (this.bossHazards.some((h) => h.x === x && h.z === z)) {
      return { ok: false, reason: '该链路被异常封锁中，无法部署' };
    }

    const isNode = ch === 'N';
    const isLink = ch === 'L' || ch === 'G';
    const isPlatform = ch === 'P';

    if (def.placement === 'platform' && !isPlatform) {
      return { ok: false, reason: `${def.name}仅可部署于高架设备平台` };
    }
    if (def.placement === 'link' && !isLink) {
      return { ok: false, reason: `${def.name}仅可部署于常规/旧链路` };
    }
    if (def.placement === 'node' && !isNode) {
      return { ok: false, reason: `${def.name}仅可部署于交换节点` };
    }
    if (def.placement === 'link_or_node' && !isLink && !isNode) {
      return { ok: false, reason: `${def.name}仅可部署于链路或交换节点` };
    }

    const intelCost = isNode ? def.costIntelOnNode : 0;
    const computeCost = def.costCompute;
    if (this.compute < computeCost) {
      return { ok: false, reason: `算力不足（需 ${computeCost}）`, computeCost, intelCost };
    }
    if (this.intel < intelCost) {
      return { ok: false, reason: `情报不足（隔离节点需 ${intelCost} 情报）`, computeCost, intelCost };
    }

    if (isNode) {
      const ns = this.nodeStates.get(key);
      if (ns && ns.isolatedBy) {
        return { ok: false, reason: '该交换节点已处于隔离状态' };
      }
      if (ns && ns.resyncCooldown > 0.01) {
        return {
          ok: false,
          reason: `节点重同步冷却中（还需 ${ns.resyncCooldown.toFixed(1)} 秒）`,
          cooldownRemaining: ns.resyncCooldown,
        };
      }
      const conn = evaluateBlockConnectivity(
        this.map,
        this.blockedSet,
        this.downgradeSet,
        key,
        this.routesByEntry,
        this.enemies
      );
      if (!conn.ok) {
        return {
          ok: false,
          reason: conn.reason,
          connectivityBlocked: true,
          blockedEntryKey: conn.blockedEntryKey,
          blockedEnemyId: conn.blockedEnemyId,
          computeCost,
          intelCost,
        };
      }
      return {
        ok: true,
        isNode: true,
        computeCost,
        intelCost,
        nextRoutes: conn.nextRoutes,
        changedEntries: conn.changedEntries,
      };
    }

    return { ok: true, isNode: false, computeCost, intelCost, nextRoutes: null, changedEntries: [] };
  }

  placeTower(type, x, z, dir = 'S', free = false) {
    const check = free
      ? { ok: true, isNode: this.getTileChar(x, z) === 'N', computeCost: 0, intelCost: 0, changedEntries: [] }
      : this.previewTowerPlacement(type, x, z);

    if (!check.ok) {
      if (!free) {
        this.emitSound('error', x, z);
        this.pushLog('告警', check.reason);
      }
      return { ok: false, reason: check.reason };
    }

    const def = TOWER_CATALOG[type];
    const base = def.lv1;
    if (!free) {
      this.compute -= check.computeCost;
      this.intel -= check.intelCost;
      this.stats.computeSpent += check.computeCost;
    }

    const dirYawMap = { N: Math.PI, E: Math.PI * 0.5, S: 0, W: -Math.PI * 0.5 };
    const tower = {
      id: this.nextEntityId++,
      type,
      name: def.name,
      x,
      z,
      level: 1,
      branch: null,
      dir,
      yaw: dirYawMap[dir] ?? 0,
      muzzleYaw: dirYawMap[dir] ?? 0,
      hp: base.hp,
      maxHp: base.hp,
      shield: 0,
      shieldTimer: 0,
      encryptedTimer: 0,
      block: base.block || 0,
      atk: base.atk || 0,
      heal: base.heal || 0,
      attackInterval: base.attackInterval || base.healInterval || 1.0,
      attackTimer: 0.15,
      range: base.range || 0,
      revealRadius: base.revealRadius || 0,
      tauntRadius: base.tauntRadius || 0,
      coneHalfCos: base.coneHalfCos || -1,
      canHitAir: Boolean(base.canHitAir),
      aoe: Boolean(base.aoe),
      cleave: false,
      pierceCount: 1,
      shieldBonus: 1.0,
      slowAmount: 0,
      slowDuration: 0,
      weakenAtk: 0,
      burnDps: 0,
      reflectRatio: 0,
      killIntelBonus: 0,
      nodeDmgReduce: base.nodeDmgReduce || 0,
      healTargets: base.healTargets || 0,
      skillCooldown: 0,
      skillMaxCooldown: def.skill ? def.skill.cooldown : 0,
      skillActiveTimer: 0,
      investedCompute: check.computeCost,
      investedIntel: check.intelCost,
      onNode: check.isNode,
      alive: true,
      recoil: 0,
      hitFlash: 0,
      scanPhase: 0,
      healTargetIds: [],
      blockedEnemyIds: [],
    };

    this.towers.push(tower);
    this.stats.towersBuilt++;

    if (check.isNode) {
      const key = tileKey(x, z);
      const ns = this.nodeStates.get(key);
      if (ns) {
        ns.isolatedBy = 'tower';
        ns.towerId = tower.id;
        ns.intelTimer = 0;
      }
      this.rebuildSpatialSetsAndRoutes(true);
      this.stats.reroutesTriggered++;
      this.spawnVfx('node_isolate', x, 0.3, z, 1.4, 0.55, '#f59e0b');
      if (!free) {
        const changedText = check.changedEntries.length ? `（影响入口 ${check.changedEntries.join('、')}）` : '';
        this.pushLog('路由', `${ns ? ns.name : '交换节点'}已由${def.name}隔离${changedText}。`);
      }
      this.emitSound('node_isolate', x, z);
    } else {
      this.spawnVfx('deploy', x, 0.25, z, 1.1, 0.45, def.color);
      if (!free) this.pushLog('部署', `已在 (${x},${z}) 部署 ${def.name}。`);
      this.emitSound('deploy', x, z);
    }

    return { ok: true, tower };
  }

  upgradeTower(towerId, branchId = null) {
    const tower = this.getTowerById(towerId);
    if (!tower) return { ok: false, reason: '设备不存在或已损毁' };
    if (tower.level >= 2) return { ok: false, reason: '已达最高等级 Lv2' };

    const def = TOWER_CATALOG[tower.type];
    let spec;
    if (def.branches) {
      if (!branchId || !def.branches[branchId]) {
        return { ok: false, reason: '请选择 Lv2 分支方向（A 或 B）' };
      }
      spec = def.branches[branchId];
    } else {
      spec = def.lv2;
    }

    const needC = spec.costCompute || 0;
    const needI = spec.costIntel || 0;
    if (this.compute < needC) return { ok: false, reason: `算力不足（需 ${needC}）` };
    if (this.intel < needI) return { ok: false, reason: `情报不足（需 ${needI}）` };

    this.compute -= needC;
    this.intel -= needI;
    this.stats.computeSpent += needC;
    tower.investedCompute += needC;
    tower.investedIntel += needI;

    const hpRatio = tower.hp / tower.maxHp;
    tower.level = 2;
    tower.branch = branchId;
    tower.name = spec.name;
    tower.maxHp = spec.hp;
    tower.hp = Math.min(spec.hp, Math.round(spec.hp * hpRatio + (spec.hp - TOWER_CATALOG[tower.type].lv1.hp) * 0.8));
    if (spec.block !== undefined) tower.block = spec.block;
    if (spec.atk !== undefined) tower.atk = spec.atk;
    if (spec.attackInterval !== undefined) tower.attackInterval = spec.attackInterval;
    if (spec.heal !== undefined) tower.heal = spec.heal;
    if (spec.healInterval !== undefined) tower.attackInterval = spec.healInterval;
    if (spec.range !== undefined) tower.range = spec.range;
    if (spec.revealRadius !== undefined) tower.revealRadius = spec.revealRadius;
    if (spec.tauntRadius !== undefined) tower.tauntRadius = spec.tauntRadius;
    if (spec.cleave) tower.cleave = true;
    if (spec.pierceCount) tower.pierceCount = spec.pierceCount;
    if (spec.shieldBonus) tower.shieldBonus = spec.shieldBonus;
    if (spec.slowAmount) tower.slowAmount = spec.slowAmount;
    if (spec.slowDuration) tower.slowDuration = spec.slowDuration;
    if (spec.weakenAtk) tower.weakenAtk = spec.weakenAtk;
    if (spec.burnDps) tower.burnDps = spec.burnDps;
    if (spec.reflectRatio) tower.reflectRatio = spec.reflectRatio;
    if (spec.killIntelBonus) tower.killIntelBonus = spec.killIntelBonus;
    if (spec.nodeDmgReduce) tower.nodeDmgReduce = spec.nodeDmgReduce;
    if (spec.healTargets) tower.healTargets = spec.healTargets;
    if (spec.skillCooldown) {
      tower.skillMaxCooldown = spec.skillCooldown;
      tower.skillCooldown = Math.min(tower.skillCooldown, spec.skillCooldown);
    }

    this.spawnVfx('upgrade', tower.x, 0.5, tower.z, 1.5, 0.6, def.color);
    this.spawnFloatingText(tower.x, 1.4, tower.z, `升级 ${spec.name}`, '#38bdf8');
    this.pushLog('升级', `${def.name} 已升级为 ${spec.name}。`);
    this.emitSound('upgrade', tower.x, tower.z);
    return { ok: true, tower };
  }

  activateTowerSkill(towerId) {
    const tower = this.getTowerById(towerId);
    if (!tower) return { ok: false, reason: '设备不存在' };
    const def = TOWER_CATALOG[tower.type];
    if (!def.skill) return { ok: false, reason: '该设备无主动技能' };
    if (tower.encryptedTimer > 0) return { ok: false, reason: '设备处于「加密」停机状态，无法释放技能' };
    if (tower.skillCooldown > 0.01) return { ok: false, reason: `技能冷却中（${tower.skillCooldown.toFixed(1)} 秒）` };

    tower.skillCooldown = tower.skillMaxCooldown;
    if (tower.type === 'honeypot') {
      const dur = def.skill.duration;
      const rad = def.skill.radius;
      tower.skillActiveTimer = dur;
      let count = 0;
      for (const e of this.enemies) {
        if (!e.alive || e.flying) continue;
        if (Math.hypot(e.x - tower.x, e.z - tower.z) <= rad) {
          e.snaredTimer = Math.max(e.snaredTimer, dur);
          if (tower.branch === 'B') {
            e.armorBreakTimer = Math.max(e.armorBreakTimer, dur);
          }
          count++;
        }
      }
      this.spawnVfx('snare_pulse', tower.x, 0.25, tower.z, rad, 0.7, '#c084fc');
      this.spawnFloatingText(tower.x, 1.35, tower.z, `诱捕 (${count})`, '#e879f9');
      this.pushLog('技能', `蜜罐释放「诱捕」，禁锢 ${count} 个地面目标！`);
      this.emitSound('skill_snare', tower.x, tower.z);
      return { ok: true, count };
    }

    if (tower.type === 'repair') {
      const rad = tower.level >= 2 ? 3.2 : def.skill.radius;
      const shieldVal = tower.level >= 2 ? TOWER_CATALOG.repair.lv2.shieldBonus : def.skill.shieldAmount;
      const dur = def.skill.shieldDuration;
      let shielded = 0;
      let cleansed = 0;
      for (const ally of this.towers) {
        if (!ally.alive) continue;
        if (Math.hypot(ally.x - tower.x, ally.z - tower.z) <= rad + 0.15) {
          ally.shield = Math.max(ally.shield, shieldVal);
          ally.shieldTimer = Math.max(ally.shieldTimer, dur);
          shielded++;
          if (ally.encryptedTimer > 0) {
            ally.encryptedTimer = 0;
            cleansed++;
          }
          this.spawnVfx('shield_burst', ally.x, 0.4, ally.z, 0.9, 0.5, '#34d399');
        }
      }
      this.spawnVfx('failover_wave', tower.x, 0.4, tower.z, rad, 0.75, '#34d399');
      const msg = cleansed > 0 ? `冗余切换 · 护盾+${shieldVal} 解除加密×${cleansed}` : `冗余切换 · 护盾+${shieldVal}`;
      this.spawnFloatingText(tower.x, 1.45, tower.z, msg, '#34d399');
      this.pushLog('技能', `修复进程释放「冗余切换」：护盾覆盖 ${shielded} 座友塔，解除加密 ${cleansed} 处。`);
      this.emitSound('skill_failover', tower.x, tower.z);
      return { ok: true, shielded, cleansed };
    }
    return { ok: false, reason: '技能未定义' };
  }

  withdrawTower(towerId) {
    const tower = this.getTowerById(towerId);
    if (!tower) return { ok: false, reason: '设备不存在' };
    const refund = Math.round(tower.investedCompute * REFUND_COMPUTE_RATIO);
    this.compute += refund;
    tower.alive = false;
    this.releaseBlockedEnemies(tower.id);

    if (tower.onNode) {
      this.openNode(tileKey(tower.x, tower.z), 'withdraw');
    }
    this.towers = this.towers.filter((t) => t.alive);
    this.spawnVfx('withdraw', tower.x, 0.3, tower.z, 0.9, 0.4, '#94a3b8');
    this.spawnFloatingText(tower.x, 1.2, tower.z, `+${refund} 算力`, '#38bdf8');
    this.pushLog('撤防', `已撤下 ${tower.name}，返还 ${refund} 算力（情报不退还）。`);
    this.emitSound('withdraw', tower.x, tower.z);
    return { ok: true, refund };
  }

  openNode(key, reason = 'destroyed') {
    const ns = this.nodeStates.get(key);
    if (!ns || !ns.isolatedBy) return;
    ns.isolatedBy = null;
    ns.towerId = null;
    ns.isolatorHp = 0;
    ns.isolatorTimer = 0;
    ns.resyncCooldown = NODE_RESYNC_COOLDOWN;
    this.rebuildSpatialSetsAndRoutes(true);
    this.stats.reroutesTriggered++;
    this.spawnVfx('node_open', ns.x, 0.35, ns.z, 1.6, 0.65, '#22d3ee');
    if (reason === 'destroyed') {
      this.stats.nodesBroken++;
      this.spawnFloatingText(ns.x, 1.5, ns.z, '旁路直通！', '#f97316');
      this.pushLog('告警', `${ns.name} 隔离防线被冲垮，恢复旁路直通！全图路由已重新收敛。`);
      this.emitSound('node_break', ns.x, ns.z);
    } else if (reason === 'expired') {
      this.spawnFloatingText(ns.x, 1.4, ns.z, '隔离器失效 · 直通', '#fbbf24');
      this.pushLog('路由', `${ns.name} 应急隔离器失效，恢复直通并进入 ${NODE_RESYNC_COOLDOWN} 秒重同步冷却。`);
      this.emitSound('node_open', ns.x, ns.z);
    } else {
      this.pushLog('路由', `${ns.name} 恢复直通，进入 ${NODE_RESYNC_COOLDOWN} 秒重同步冷却。`);
    }
  }

  previewItemTarget(itemId, x, z) {
    const item = ITEM_CATALOG[itemId];
    if (!item) return { ok: false, reason: '未知道具' };
    if (this.itemCooldowns[itemId] > 0.01) {
      return { ok: false, reason: `${item.name}冷却中（${this.itemCooldowns[itemId].toFixed(1)} 秒）` };
    }
    if (item.costType === 'intel' && this.intel < item.cost) {
      return { ok: false, reason: `情报不足（需 ${item.cost}）` };
    }
    if (item.costType === 'compute' && this.compute < item.cost) {
      return { ok: false, reason: `算力不足（需 ${item.cost}）` };
    }

    if (itemId === 'isolator') {
      const ch = this.getTileChar(x, z);
      if (ch !== 'N') return { ok: false, reason: '应急隔离器只能投放在交换节点上' };
      const key = tileKey(x, z);
      const ns = this.nodeStates.get(key);
      if (ns.isolatedBy) return { ok: false, reason: '该节点当前已处于隔离状态' };
      if (ns.resyncCooldown > 0.01) return { ok: false, reason: `节点重同步冷却中（${ns.resyncCooldown.toFixed(1)} 秒）` };
      const conn = evaluateBlockConnectivity(
        this.map,
        this.blockedSet,
        this.downgradeSet,
        key,
        this.routesByEntry,
        this.enemies
      );
      if (!conn.ok) {
        return { ok: false, reason: conn.reason, connectivityBlocked: true, blockedEntryKey: conn.blockedEntryKey };
      }
      return { ok: true, nextRoutes: conn.nextRoutes, changedEntries: conn.changedEntries };
    }

    if (itemId === 'downgrade') {
      const ch = this.getTileChar(x, z);
      if (!isBaseWalkableChar(ch) && ch !== 'P') {
        return { ok: false, reason: '请投放在可影响链路的片区' };
      }
      // 模拟降级片区后的路线变化预览
      const tempSet = new Set(this.downgradeSet);
      const rCeil = Math.ceil(item.radius);
      let coveredWalkable = 0;
      for (let gz = Math.max(0, Math.floor(z - rCeil)); gz <= Math.min(this.map.rows - 1, Math.ceil(z + rCeil)); gz++) {
        for (let gx = Math.max(0, Math.floor(x - rCeil)); gx <= Math.min(this.map.cols - 1, Math.ceil(x + rCeil)); gx++) {
          if (Math.hypot(gx - x, gz - z) <= item.radius + 0.15 && isBaseWalkableChar(this.getTileChar(gx, gz))) {
            tempSet.add(tileKey(gx, gz));
            coveredWalkable++;
          }
        }
      }
      if (coveredWalkable === 0) return { ok: false, reason: '该区域没有可降级的链路' };
      const conn = evaluateBlockConnectivity(this.map, this.blockedSet, tempSet, null, this.routesByEntry, null);
      return { ok: true, nextRoutes: conn.nextRoutes, changedEntries: conn.changedEntries };
    }

    if (itemId === 'restore') {
      const tower = this.getTowerAt(x, z);
      if (!tower) return { ok: false, reason: '请直接选中一座己方防御塔执行备份还原' };
      if (tower.hp >= tower.maxHp && tower.encryptedTimer <= 0) {
        return { ok: false, reason: '目标设备满耐久且未被加密' };
      }
      return { ok: true, targetTower: tower };
    }

    return { ok: false, reason: '无法使用' };
  }

  useItem(itemId, x, z, free = false) {
    const check = free ? { ok: true, changedEntries: [] } : this.previewItemTarget(itemId, x, z);
    if (!check.ok) {
      if (!free) {
        this.emitSound('error', x, z);
        this.pushLog('告警', check.reason);
      }
      return { ok: false, reason: check.reason };
    }

    const item = ITEM_CATALOG[itemId];
    if (!free) {
      if (item.costType === 'intel') this.intel -= item.cost;
      else this.compute -= item.cost;
    }
    this.itemCooldowns[itemId] = item.cooldown;

    if (itemId === 'isolator') {
      const key = tileKey(x, z);
      const ns = this.nodeStates.get(key);
      ns.isolatedBy = 'isolator';
      ns.towerId = null;
      ns.isolatorHp = item.hp;
      ns.isolatorMaxHp = item.hp;
      ns.isolatorTimer = item.duration;
      ns.isolatorMaxTimer = item.duration;
      this.rebuildSpatialSetsAndRoutes(true);
      this.stats.reroutesTriggered++;
      this.spawnVfx('node_isolate', x, 0.35, z, 1.45, 0.55, '#fbbf24');
      this.spawnFloatingText(x, 1.4, z, '应急隔离！', '#fbbf24');
      this.pushLog('道具', `在 ${ns.name} 投放「应急隔离器」（不产生情报）。`);
      this.emitSound('item_isolator', x, z);
      return { ok: true };
    }

    if (itemId === 'downgrade') {
      this.downgradeZones.push({
        id: this.nextEntityId++,
        x,
        z,
        radius: item.radius,
        timer: item.duration,
        maxTimer: item.duration,
      });
      // 立即对片区内伪装木马/蛰影显形
      for (const e of this.enemies) {
        if (!e.alive || e.flying) continue;
        if (Math.hypot(e.x - x, e.z - z) <= item.radius + 0.15) {
          this.revealEnemy(e, '协议降级');
        }
      }
      this.rebuildSpatialSetsAndRoutes(true);
      this.stats.reroutesTriggered++;
      this.spawnVfx('downgrade_drop', x, 0.25, z, item.radius, 0.7, '#f59e0b');
      this.spawnFloatingText(x, 1.3, z, '协议降级！', '#f59e0b');
      this.pushLog('道具', `已对 (${x},${z}) 片区实施「协议降级」，敌军减速显形并重选路由。`);
      this.emitSound('item_downgrade', x, z);
      return { ok: true };
    }

    if (itemId === 'restore') {
      const tower = this.getTowerAt(x, z);
      if (!tower) return { ok: false, reason: '未找到友塔' };
      const healAmt = Math.round(item.healFlat + tower.maxHp * item.healRatio);
      tower.hp = Math.min(tower.maxHp, tower.hp + healAmt);
      const wasEncrypted = tower.encryptedTimer > 0;
      tower.encryptedTimer = 0;
      this.spawnVfx('restore_burst', tower.x, 0.45, tower.z, 1.25, 0.65, '#34d399');
      this.spawnFloatingText(tower.x, 1.45, tower.z, wasEncrypted ? `+${healAmt} · 解除加密` : `+${healAmt}`, '#34d399');
      this.pushLog('道具', `对 ${tower.name} 执行「备份还原」，恢复 ${healAmt} 耐久${wasEncrypted ? '并解除加密' : ''}。`);
      this.emitSound('item_restore', x, z);
      return { ok: true };
    }

    return { ok: false };
  }

  callNextWaveEarly() {
    if (this.waveState !== 'prep' || this.waveIndex >= this.totalWaves) return false;
    const bonus = this.waveIndex === 0 ? 0 : 20;
    if (bonus > 0) {
      this.compute += bonus;
      this.spawnFloatingText(8, 1.6, 5, `提前出击 +${bonus} 算力`, '#38bdf8');
    }
    this.startNextWave();
    return true;
  }

  startNextWave() {
    if (this.waveIndex >= this.totalWaves) return;
    const wave = this.map.waves[this.waveIndex];
    this.waveIndex++;
    this.waveState = 'active';
    this.spawnQueue = [];
    for (const grp of wave.spawns) {
      for (let i = 0; i < grp.count; i++) {
        this.spawnQueue.push({
          delay: grp.delay + i * grp.interval,
          entry: grp.entry,
          type: grp.type,
        });
      }
    }
    this.spawnQueue.sort((a, b) => a.delay - b.delay);

    this.pushLog(
      wave.isBossWave ? '一级告警' : wave.isSurgeWave ? '洪峰告警' : '波次',
      `第 ${this.waveIndex}/${this.totalWaves} 波「${wave.title}」来袭！`
    );
    this.emitSound(wave.isBossWave ? 'boss_wave' : 'wave_start', 8, 5);
  }

  spawnEnemy(type, entryKey, customPos = null, isClone = false) {
    const def = ENEMY_CATALOG[type];
    const entry = this.map.entries[entryKey] || Object.values(this.map.entries)[0];
    const sx = customPos ? customPos.x : entry.x;
    const sz = customPos ? customPos.z : entry.z;

    const routeRes = customPos
      ? findShortestPathToExits(this.map, Math.round(sx), Math.round(sz), this.blockedSet, this.downgradeSet)
      : this.routesByEntry[entryKey];

    // 飞行伪热点直接锁定对应入口原定目标出口（若无则取首个出口）
    const exitKeys = Object.keys(this.map.exits);
    const chosenExitKey = (routeRes && routeRes.exitKey) || exitKeys[0];
    const exitCoord = this.map.exits[chosenExitKey];

    const hpScale = 1 + Math.max(0, this.waveIndex - 1) * 0.045;
    const maxHp = Math.round((isClone ? def.hp * 0.62 : def.hp) * hpScale);

    const enemy = {
      id: this.nextEntityId++,
      type,
      name: isClone ? `${def.name}(复制)` : def.name,
      isBoss: Boolean(def.isBoss),
      isClone,
      flying: Boolean(def.flying),
      entryKey,
      targetExitKey: chosenExitKey,
      x: sx,
      z: sz,
      y: def.flying ? 1.85 : 0.25,
      vx: 0,
      vz: 1,
      yaw: 0,
      hp: maxHp,
      maxHp,
      shield: 0,
      maxShield: 0,
      speed: def.speed,
      blockCost: def.blockCost,
      atk: def.atk,
      attackInterval: def.attackInterval || 1.2,
      attackTimer: 0.35,
      specialTimer: type === 'packer' ? 1.6 : def.isBoss ? 4.2 : 0,
      bossPhase: 1,
      armorReduction: 0,
      cloaked: type === 'trojan' || type === 'boss_lurk',
      revealed: false,
      slowTimer: 0,
      slowFactor: 0,
      weakenTimer: 0,
      weakenFactor: 0,
      armorBreakTimer: 0,
      burnTimer: 0,
      burnDps: 0,
      snaredTimer: 0,
      blockingTowerId: null,
      bashedNodeKey: null,
      passedNodes: new Set(),
      path: def.flying ? [{ x: sx, z: sz }, { x: exitCoord.x, z: exitCoord.z }] : (routeRes ? [...routeRes.path] : []),
      pathIdx: def.flying ? 1 : 1,
      alive: true,
      hitFlash: 0,
      lungeAnim: 0,
      walkCycle: this.rng.range(0, Math.PI * 2),
      spawnTime: this.simTime,
    };

    if (enemy.path.length <= 1 && !enemy.flying && routeRes && routeRes.path.length > 0) {
      enemy.pathIdx = 0;
    }

    this.enemies.push(enemy);
    if (def.isBoss) {
      this.spawnVfx('boss_spawn', sx, 0.5, sz, 2.2, 0.9, def.color);
      this.spawnFloatingText(sx, 1.9, sz, `⚠ ${def.name} 降临`, def.color);
    }
    return enemy;
  }

  revealEnemy(enemy, sourceLabel = '') {
    if (!enemy.cloaked || enemy.revealed) return;
    enemy.cloaked = false;
    enemy.revealed = true;
    this.spawnVfx('reveal', enemy.x, enemy.y + 0.3, enemy.z, 1.0, 0.45, '#facc15');
    this.spawnFloatingText(enemy.x, 1.25, enemy.z, '显形！', '#facc15');
    if (sourceLabel) {
      this.emitSound('reveal', enemy.x, enemy.z);
    }
  }

  releaseBlockedEnemies(towerId) {
    for (const e of this.enemies) {
      if (e.blockingTowerId === towerId) {
        e.blockingTowerId = null;
      }
    }
  }

  damageTower(tower, amount, sourceEnemy = null, isRanged = false, applyEncrypt = 0) {
    if (!tower || !tower.alive) return;
    let dmg = amount;
    if (tower.nodeDmgReduce > 0) {
      dmg *= 1 - tower.nodeDmgReduce;
    }
    dmg = Math.max(1, Math.round(dmg));
    tower.hitFlash = 0.22;

    // 蜜罐分支 A 伤害反弹
    if (tower.reflectRatio > 0 && sourceEnemy && sourceEnemy.alive) {
      this.damageEnemy(sourceEnemy, Math.round(dmg * tower.reflectRatio), tower, { ignoreCloak: true, isReflect: true });
    }

    if (tower.shield > 0) {
      const absorbed = Math.min(tower.shield, dmg);
      tower.shield -= absorbed;
      dmg -= absorbed;
    }
    tower.hp -= dmg;

    if (applyEncrypt > 0 && !TOWER_CATALOG[tower.type].immuneEncryption) {
      tower.encryptedTimer = Math.max(tower.encryptedTimer, applyEncrypt);
      this.spawnFloatingText(tower.x, 1.35, tower.z, '加密停机!', '#e879f9');
    }

    if (tower.hp <= 0) {
      tower.hp = 0;
      tower.alive = false;
      this.stats.towersLost++;
      this.releaseBlockedEnemies(tower.id);
      this.spawnVfx('tower_break', tower.x, 0.45, tower.z, 1.4, 0.6, '#f43f5e');
      this.spawnFloatingText(tower.x, 1.4, tower.z, `${tower.name} 损毁!`, '#f43f5e');
      this.pushLog('告警', `防线设备「${tower.name}」已被敌军摧毁！`);
      this.emitSound('tower_destroy', tower.x, tower.z);
      if (tower.onNode) {
        this.openNode(tileKey(tower.x, tower.z), 'destroyed');
      }
      this.towers = this.towers.filter((t) => t.alive);
    }
  }

  damageNodeIsolator(ns, amount) {
    if (!ns || ns.isolatedBy !== 'isolator') return;
    ns.isolatorHp -= Math.round(amount);
    this.spawnVfx('hit', ns.x, 0.4, ns.z, 0.65, 0.25, '#fbbf24');
    if (ns.isolatorHp <= 0) {
      this.openNode(ns.key, 'destroyed');
    }
  }

  damageEnemy(enemy, amount, sourceTower = null, opts = {}) {
    if (!enemy || !enemy.alive) return;
    let dmg = amount;
    if (enemy.armorBreakTimer > 0) dmg *= 1.3;
    if (enemy.armorReduction > 0) dmg *= 1 - enemy.armorReduction;
    if (opts.shieldBonus && (enemy.shield > 0 || enemy.isBoss)) {
      dmg *= opts.shieldBonus;
    }
    dmg = Math.max(1, Math.round(dmg));
    this.stats.damageDealt += dmg;
    enemy.hitFlash = 0.16;

    if (enemy.shield > 0) {
      const absorbed = Math.min(enemy.shield, dmg);
      enemy.shield -= absorbed;
      dmg -= absorbed;
    }
    enemy.hp -= dmg;

    if (opts.slowAmount && opts.slowDuration) {
      enemy.slowTimer = Math.max(enemy.slowTimer, opts.slowDuration);
      enemy.slowFactor = Math.max(enemy.slowFactor, opts.slowAmount);
    }
    if (opts.weakenAtk && opts.slowDuration) {
      enemy.weakenTimer = Math.max(enemy.weakenTimer, opts.slowDuration);
      enemy.weakenFactor = Math.max(enemy.weakenFactor, opts.weakenAtk);
    }
    if (opts.burnDps) {
      enemy.burnTimer = Math.max(enemy.burnTimer, 3.0);
      enemy.burnDps = Math.max(enemy.burnDps, opts.burnDps);
    }

    if (enemy.hp <= 0) {
      this.killEnemy(enemy, opts);
    }
  }

  killEnemy(enemy, opts = {}) {
    if (!enemy.alive) return;
    enemy.alive = false;
    const def = ENEMY_CATALOG[enemy.type];
    this.stats.kills++;
    const cReward = enemy.isClone ? Math.round(def.rewardCompute * 0.5) : def.rewardCompute;
    const iReward = enemy.isClone ? 0 : def.rewardIntel;
    this.compute += cReward;
    if (iReward > 0) {
      this.intel += iReward;
      this.stats.intelEarned += iReward;
    }

    // 检查周围是否有分支 A 蜜罐触发击杀情报回收
    for (const t of this.towers) {
      if (t.alive && t.killIntelBonus > 0 && Math.hypot(t.x - enemy.x, t.z - enemy.z) <= t.tauntRadius) {
        this.intel += t.killIntelBonus;
        this.stats.intelEarned += t.killIntelBonus;
        break;
      }
    }

    // 木马未显形被波及消灭时触发载荷自爆伤害周围防御塔
    if (enemy.type === 'trojan' && enemy.cloaked && !enemy.revealed) {
      this.spawnVfx('payload_blast', enemy.x, 0.45, enemy.z, def.payloadRadius, 0.6, '#ef4444');
      this.spawnFloatingText(enemy.x, 1.4, enemy.z, '木马载荷爆破!', '#ef4444');
      this.pushLog('告警', '未显形的「木马」被波及击毁，释放恶意载荷炸伤附近设备！');
      for (const t of this.towers) {
        if (t.alive && Math.hypot(t.x - enemy.x, t.z - enemy.z) <= def.payloadRadius) {
          this.damageTower(t, def.payloadDamage, enemy, true, 0);
        }
      }
    }

    this.spawnVfx(enemy.isBoss ? 'boss_death' : 'enemy_death', enemy.x, enemy.y + 0.25, enemy.z, enemy.isBoss ? 2.8 : 0.9, enemy.isBoss ? 1.0 : 0.42, def.color);
    if (iReward > 0) {
      this.spawnFloatingText(enemy.x, enemy.y + 0.8, enemy.z, `+${cReward}⚡ +${iReward}◈`, '#fde047');
    } else if (cReward >= 15) {
      this.spawnFloatingText(enemy.x, enemy.y + 0.7, enemy.z, `+${cReward}⚡`, '#38bdf8');
    }
    this.emitSound(enemy.isBoss ? 'boss_death' : 'enemy_death', enemy.x, enemy.z);
  }

  spawnAmbientPacket(randomProgress = false) {
    const keys = Object.keys(this.routesByEntry);
    if (keys.length === 0) return;
    const ek = keys[Math.floor(this.rng.next() * keys.length)];
    const r = this.routesByEntry[ek];
    if (!r || !r.reachable || r.path.length < 2) return;
    this.ambientPackets.push({
      id: this.nextEntityId++,
      entryKey: ek,
      path: r.path,
      segIdx: randomProgress ? Math.floor(this.rng.next() * (r.path.length - 1)) : 0,
      t: randomProgress ? this.rng.next() : 0,
      speed: 2.3 + this.rng.next() * 0.7,
      color: this.map.entries[ek].color,
    });
  }

  step(dt = FIXED_DT) {
    if (this.waveState === 'victory' || this.waveState === 'defeat') return;

    this.simTime += dt;
    this.tickCount++;

    // 1. 道具冷却与降级区计时
    for (const k of Object.keys(this.itemCooldowns)) {
      if (this.itemCooldowns[k] > 0) {
        this.itemCooldowns[k] = Math.max(0, this.itemCooldowns[k] - dt);
      }
    }

    let needReroute = false;
    for (let i = this.downgradeZones.length - 1; i >= 0; i--) {
      this.downgradeZones[i].timer -= dt;
      if (this.downgradeZones[i].timer <= 0) {
        this.downgradeZones.splice(i, 1);
        needReroute = true;
      }
    }
    for (let i = this.bossHazards.length - 1; i >= 0; i--) {
      this.bossHazards[i].timer -= dt;
      if (this.bossHazards[i].timer <= 0) {
        this.bossHazards.splice(i, 1);
        needReroute = true;
      }
    }

    // 2. 交换节点状态（重同步冷却、隔离器到期、持续守点产出情报）
    for (const ns of this.nodeStates.values()) {
      if (ns.resyncCooldown > 0) {
        ns.resyncCooldown = Math.max(0, ns.resyncCooldown - dt);
      }
      if (ns.isolatedBy === 'isolator') {
        ns.isolatorTimer -= dt;
        if (ns.isolatorTimer <= 0) {
          this.openNode(ns.key, 'expired');
          needReroute = false; // openNode 内部已触发
        }
      } else if (ns.isolatedBy === 'tower' && this.waveState === 'active') {
        // 仅玩家塔隔离节点并在交战期间持续产生情报；只要存在敌人靠近或战斗即产出
        const tower = this.getTowerById(ns.towerId);
        if (tower && tower.alive && this.enemies.length > 0) {
          ns.intelTimer += dt;
          if (ns.intelTimer >= INTEL_HOLD_INTERVAL) {
            ns.intelTimer -= INTEL_HOLD_INTERVAL;
            this.intel += INTEL_HOLD_AMOUNT;
            this.stats.intelEarned += INTEL_HOLD_AMOUNT;
            this.spawnFloatingText(ns.x, 1.5, ns.z, `+${INTEL_HOLD_AMOUNT} 情报`, '#a78bfa');
          }
        }
      }
    }

    if (needReroute) {
      this.rebuildSpatialSetsAndRoutes(true);
    }

    // 3. Boss 预警倒计时落子
    for (let i = this.bossWarnings.length - 1; i >= 0; i--) {
      const w = this.bossWarnings[i];
      w.timer -= dt;
      if (w.timer <= 0) {
        this.bossWarnings.splice(i, 1);
        this.resolveBossWarning(w);
      }
    }

    // 4. 波次进程与刷兵
    if (this.waveState === 'prep') {
      this.waveTimer -= dt;
      if (this.waveTimer <= 0) {
        this.startNextWave();
      }
    } else if (this.waveState === 'active') {
      this.computeRegenTimer += dt;
      if (this.computeRegenTimer >= 1.0) {
        this.computeRegenTimer -= 1.0;
        this.compute += 3;
      }

      while (this.spawnQueue.length > 0 && this.spawnQueue[0].delay <= 0) {
        const sp = this.spawnQueue.shift();
        this.spawnEnemy(sp.type, sp.entry);
      }
      for (const sp of this.spawnQueue) {
        sp.delay -= dt;
      }
    }

    // 5. 更新正常业务流量视觉粒子
    this.ambientSpawnTimer -= dt;
    if (this.ambientSpawnTimer <= 0) {
      this.ambientSpawnTimer = 0.55;
      if (this.ambientPackets.length < 16) this.spawnAmbientPacket(false);
    }
    for (let i = this.ambientPackets.length - 1; i >= 0; i--) {
      const p = this.ambientPackets[i];
      p.t += p.speed * dt;
      if (p.t >= 1.0) {
        p.t -= 1.0;
        p.segIdx++;
        if (p.segIdx >= p.path.length - 1) {
          this.ambientPackets.splice(i, 1);
        }
      }
    }

    // 6. 防御塔状态、扫描显形、阻挡分配、攻击与治疗
    this.updateTowers(dt);

    // 7. 敌人移动、复制、寻路转弯、攻塔/节点、Boss 技能
    this.updateEnemies(dt);

    // 8. 弹道与特效更新
    this.updateProjectilesAndVfx(dt);

    // 9. 检查波次结算或胜利
    if (this.integrity <= 0) {
      this.integrity = 0;
      this.waveState = 'defeat';
      this.pushLog('失守', '中枢完整度归零！防线崩溃。');
      this.emitSound('defeat', 8, 5);
    } else if (this.waveState === 'active' && this.spawnQueue.length === 0 && this.enemies.length === 0) {
      const finishedWave = this.map.waves[this.waveIndex - 1];
      if (finishedWave && finishedWave.intelReward) {
        this.intel += finishedWave.intelReward;
        this.stats.intelEarned += finishedWave.intelReward;
      }
      if (this.waveIndex >= this.totalWaves) {
        this.waveState = 'victory';
        this.pushLog('胜利', `已彻底清除「${this.map.name}」全部入侵威胁！`);
        this.emitSound('victory', 8, 5);
      } else {
        this.waveState = 'prep';
        this.waveTimer = 10.0;
        this.pushLog('情报', `第 ${this.waveIndex} 波清除完毕，回收情报 +${finishedWave.intelReward}。`);
      }
    }
  }

  resolveBossWarning(w) {
    if (w.kind === 'flood_surge') {
      const ns = this.nodeStates.get(tileKey(w.x, w.z));
      this.spawnVfx('boss_surge', w.x, 0.5, w.z, 1.8, 0.7, '#f43f5e');
      this.emitSound('boss_ability', w.x, w.z);
      if (ns && ns.isolatedBy === 'isolator') {
        this.damageNodeIsolator(ns, 999); // 万傀洪峰直接冲毁应急隔离器
      } else if (ns && ns.isolatedBy === 'tower') {
        const t = this.getTowerById(ns.towerId);
        if (t) this.damageTower(t, 360, null, true, 0);
      }
      return;
    }

    if (w.kind === 'blackhole' || w.kind === 'lockdown') {
      const key = tileKey(w.x, w.z);
      const conn = evaluateBlockConnectivity(
        this.map,
        this.blockedSet,
        this.downgradeSet,
        key,
        this.routesByEntry,
        this.enemies
      );
      if (!conn.ok) {
        this.pushLog('路由', 'Boss 异常路障试图封死通道，被汐域路由保护协议拦截偏移。');
        return;
      }
      this.bossHazards.push({
        id: this.nextEntityId++,
        kind: w.kind,
        x: w.x,
        z: w.z,
        timer: w.kind === 'blackhole' ? 8.5 : 10.5,
        maxTimer: w.kind === 'blackhole' ? 8.5 : 10.5,
      });
      this.rebuildSpatialSetsAndRoutes(true);
      this.stats.reroutesTriggered++;
      this.spawnVfx(w.kind, w.x, 0.4, w.z, 1.4, 0.7, w.kind === 'blackhole' ? '#2dd4bf' : '#fb7185');
      this.spawnFloatingText(w.x, 1.5, w.z, w.kind === 'blackhole' ? '伪路由黑洞！' : '运维环锁死！', '#fb7185');
      this.pushLog('告警', `${w.kind === 'blackhole' ? '蜃楼制造「伪路由」黑洞' : '蛰影锁死一段运维环'}，全图流量重新收敛！`);
      this.emitSound('boss_ability', w.x, w.z);
    }
  }

  updateTowers(dt) {
    // 清理过时阻挡关系并重算当前阻挡
    for (const t of this.towers) {
      if (!t.alive) continue;
      if (t.hitFlash > 0) t.hitFlash = Math.max(0, t.hitFlash - dt);
      if (t.recoil > 0) t.recoil = Math.max(0, t.recoil - dt * 4.5);
      if (t.encryptedTimer > 0) t.encryptedTimer = Math.max(0, t.encryptedTimer - dt);
      if (t.skillCooldown > 0) t.skillCooldown = Math.max(0, t.skillCooldown - dt);
      if (t.skillActiveTimer > 0) t.skillActiveTimer = Math.max(0, t.skillActiveTimer - dt);
      if (t.shieldTimer > 0) {
        t.shieldTimer -= dt;
        if (t.shieldTimer <= 0) t.shield = 0;
      }
      t.blockedEnemyIds = [];
      t.healTargetIds = [];
    }

    // 分配地面阻挡（不阻挡飞行伪热点）
    const blockers = this.towers.filter((t) => t.alive && t.block > 0 && !t.onNode);
    for (const e of this.enemies) {
      if (!e.alive || e.flying) continue;
      if (e.blockingTowerId) {
        const bt = this.getTowerById(e.blockingTowerId);
        if (!bt || !bt.alive || Math.hypot(e.x - bt.x, e.z - bt.z) > 0.85) {
          e.blockingTowerId = null;
        }
      }
      if (!e.blockingTowerId) {
        // 寻找所在格上的可阻挡塔（优先蜜罐）
        let bestBlocker = null;
        let usedSlots = 0;
        for (const t of blockers) {
          const d = Math.hypot(e.x - t.x, e.z - t.z);
          if (d <= 0.52) {
            const curCost = this.enemies
              .filter((x) => x.alive && x.blockingTowerId === t.id)
              .reduce((acc, x) => acc + x.blockCost, 0);
            if (curCost + e.blockCost <= t.block) {
              if (!bestBlocker || t.type === 'honeypot') {
                bestBlocker = t;
                usedSlots = curCost;
              }
            }
          }
        }
        if (bestBlocker) {
          e.blockingTowerId = bestBlocker.id;
        }
      }
      if (e.blockingTowerId) {
        const bt = this.getTowerById(e.blockingTowerId);
        if (bt) {
          bt.blockedEnemyIds.push(e.id);
          // 阻挡自动令伪装木马显形（潜伏蛰影需沙箱或降级）
          if (e.type === 'trojan') this.revealEnemy(e, '阻挡');
        }
      }
    }

    // 执行各塔逻辑
    for (const t of this.towers) {
      if (!t.alive) continue;

      // 沙箱扫描显形（即使短暂加密停止攻击，雷达主动侦测或停止？2.8.3：加密使塔暂时停止攻击、治疗和释放技能）
      if (t.encryptedTimer > 0) continue;

      if (t.type === 'sandbox') {
        t.scanPhase = (t.scanPhase + dt * 1.4) % 1;
        for (const e of this.enemies) {
          if (!e.alive || e.flying) continue;
          if (e.cloaked && Math.hypot(e.x - t.x, e.z - t.z) <= t.revealRadius) {
            this.revealEnemy(e, '沙箱');
          }
        }
      }

      if (t.type === 'repair') {
        t.attackTimer -= dt;
        if (t.attackTimer <= 0) {
          const candidates = this.towers
            .filter((ally) => ally.alive && ally.hp < ally.maxHp && Math.hypot(ally.x - t.x, ally.z - t.z) <= t.range + 0.15)
            .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
          if (candidates.length > 0) {
            t.attackTimer = t.attackInterval;
            const targets = candidates.slice(0, t.healTargets);
            for (const ally of targets) {
              ally.hp = Math.min(ally.maxHp, ally.hp + t.heal);
              t.healTargetIds.push(ally.id);
              this.spawnVfx('heal_beam', t.x, 0.9, t.z, 0.5, 0.45, '#34d399', { tx: ally.x, ty: 0.55, tz: ally.z });
            }
            this.emitSound('heal', t.x, t.z);
          } else {
            t.attackTimer = 0.2;
          }
        }
        continue;
      }

      if (t.atk <= 0) continue;

      t.attackTimer -= dt;
      if (t.attackTimer > 0) continue;

      // 寻找有效目标：优先离出口最近（剩余路程最短）
      if (t.type === 'firewall' || t.type === 'honeypot') {
        let targets = t.blockedEnemyIds.map((id) => this.enemies.find((e) => e.id === id && e.alive)).filter(Boolean);
        if (targets.length === 0 && t.onNode) {
          // 节点上的防火墙攻击相邻链路格内逼近的敌人
          targets = this.enemies.filter((e) => e.alive && !e.flying && Math.hypot(e.x - t.x, e.z - t.z) <= t.range);
        }
        if (targets.length > 0) {
          t.attackTimer = t.attackInterval;
          t.recoil = 1.0;
          if (t.cleave) {
            for (const tg of targets) {
              this.damageEnemy(tg, t.atk, t);
            }
            this.spawnVfx('cleave', t.x, 0.35, t.z, 1.3, 0.3, '#38bdf8');
          } else {
            const primary = targets[0];
            t.muzzleYaw = Math.atan2(primary.x - t.x, primary.z - t.z);
            this.damageEnemy(primary, t.atk, t);
            this.spawnVfx('melee_spark', (t.x + primary.x) * 0.5, 0.4, (t.z + primary.z) * 0.5, 0.45, 0.22, t.type === 'honeypot' ? '#c084fc' : '#38bdf8');
          }
          this.emitSound('firewall_hit', t.x, t.z);
        } else {
          t.attackTimer = 0.12;
        }
      } else if (t.type === 'sandbox') {
        const groundInRange = this.enemies.filter(
          (e) => e.alive && !e.flying && Math.hypot(e.x - t.x, e.z - t.z) <= t.range
        );
        if (groundInRange.length > 0) {
          t.attackTimer = t.attackInterval;
          t.recoil = 0.85;
          for (const e of groundInRange) {
            this.damageEnemy(e, t.atk, t, { burnDps: t.burnDps });
          }
          this.spawnVfx('sandbox_aoe', t.x, 0.25, t.z, t.range, 0.45, '#fb923c');
          this.emitSound('sandbox_aoe', t.x, t.z);
        } else {
          t.attackTimer = 0.15;
        }
      } else if (t.type === 'interceptor') {
        const dirVec = this.getDirVector(t.dir);
        const candidates = [];
        for (const e of this.enemies) {
          if (!e.alive) continue;
          if (e.cloaked) continue; // 无法主动选中未显形伪装目标
          const dx = e.x - t.x;
          const dz = e.z - t.z;
          const dist = Math.hypot(dx, dz);
          if (dist > t.range || dist < 0.01) continue;
          const dot = (dx / dist) * dirVec.x + (dz / dist) * dirVec.z;
          if (dot >= t.coneHalfCos) {
            const remSteps = e.flying
              ? Math.hypot(e.x - this.map.exits[e.targetExitKey].x, e.z - this.map.exits[e.targetExitKey].z)
              : Math.max(0, e.path.length - e.pathIdx);
            candidates.push({ enemy: e, remSteps, dist });
          }
        }
        if (candidates.length > 0) {
          candidates.sort((a, b) => a.remSteps - b.remSteps || a.dist - b.dist);
          const target = candidates[0].enemy;
          t.attackTimer = t.attackInterval;
          t.recoil = 1.0;
          t.muzzleYaw = Math.atan2(target.x - t.x, target.z - t.z);

          if (t.branch === 'A') {
            // 穿透阵列：沿射线穿透最多 3 个目标（不可穿透伤害不锁定目标但会波及直线上的显形/隐形敌人！）
            const rx = target.x - t.x;
            const rz = target.z - t.z;
            const rLen = Math.hypot(rx, rz) || 1;
            const ux = rx / rLen;
            const uz = rz / rLen;
            const maxRay = t.range + 0.5;
            const lineHits = [];
            for (const e of this.enemies) {
              if (!e.alive) continue;
              const px = e.x - t.x;
              const pz = e.z - t.z;
              const proj = px * ux + pz * uz;
              if (proj > 0 && proj <= maxRay) {
                const perp = Math.abs(px * uz - pz * ux);
                if (perp <= 0.55) {
                  lineHits.push({ enemy: e, proj });
                }
              }
            }
            lineHits.sort((a, b) => a.proj - b.proj);
            const hitList = lineHits.slice(0, t.pierceCount);
            const endX = t.x + ux * maxRay;
            const endZ = t.z + uz * maxRay;
            this.projectiles.push({
              id: this.nextEntityId++,
              kind: 'rail_beam',
              sx: t.x,
              sy: 0.95,
              sz: t.z,
              tx: endX,
              ty: target.y + 0.25,
              tz: endZ,
              progress: 0,
              speed: 6.5,
              color: '#67e8f9',
            });
            for (const h of hitList) {
              this.damageEnemy(h.enemy, t.atk, t, { shieldBonus: t.shieldBonus });
            }
            this.emitSound('rail_shot', t.x, t.z);
          } else {
            // 单体 / 压制信标弹道
            this.projectiles.push({
              id: this.nextEntityId++,
              kind: t.branch === 'B' ? 'suppress_bolt' : 'interceptor_bolt',
              sx: t.x,
              sy: 0.95,
              sz: t.z,
              x: t.x,
              y: 0.95,
              z: t.z,
              tx: target.x,
              ty: target.y + 0.25,
              tz: target.z,
              targetId: target.id,
              progress: 0,
              speed: 5.5,
              color: t.branch === 'B' ? '#fbbf24' : '#22d3ee',
              damage: t.atk,
              sourceTowerId: t.id,
              slowAmount: t.slowAmount,
              slowDuration: t.slowDuration,
              weakenAtk: t.weakenAtk,
            });
            this.emitSound(t.branch === 'B' ? 'suppress_shot' : 'laser_shot', t.x, t.z);
          }
        } else {
          t.attackTimer = 0.12;
        }
      }
    }
  }

  getDirVector(dir) {
    if (dir === 'N') return { x: 0, z: -1 };
    if (dir === 'E') return { x: 1, z: 0 };
    if (dir === 'W') return { x: -1, z: 0 };
    return { x: 0, z: 1 };
  }

  updateEnemies(dt) {
    const newSpawns = [];

    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (e.lungeAnim > 0) e.lungeAnim = Math.max(0, e.lungeAnim - dt * 3.5);
      if (e.slowTimer > 0) {
        e.slowTimer -= dt;
        if (e.slowTimer <= 0) e.slowFactor = 0;
      }
      if (e.weakenTimer > 0) {
        e.weakenTimer -= dt;
        if (e.weakenTimer <= 0) e.weakenFactor = 0;
      }
      if (e.armorBreakTimer > 0) e.armorBreakTimer -= dt;

      // 沙箱Lv2 持续灼烧
      if (e.burnTimer > 0) {
        e.burnTimer -= dt;
        const burnStep = e.burnDps * dt;
        this.damageEnemy(e, burnStep, null, { isDot: true });
        if (!e.alive) continue;
      }

      // 诱捕禁锢状态（Lv2 分支B 持续电击）
      if (e.snaredTimer > 0) {
        e.snaredTimer -= dt;
        for (const t of this.towers) {
          if (t.alive && t.branch === 'B' && t.type === 'honeypot' && Math.hypot(t.x - e.x, t.z - e.z) <= 2.4) {
            this.damageEnemy(e, TOWER_CATALOG.honeypot.branches.B.snareDps * dt, t, { isDot: true });
            break;
          }
        }
        continue;
      }

      // 检查旧链路或降级区显形
      if (!e.flying) {
        const cx = Math.max(0, Math.min(this.map.cols - 1, Math.round(e.x)));
        const cz = Math.max(0, Math.min(this.map.rows - 1, Math.round(e.z)));
        const key = tileKey(cx, cz);
        const ch = this.getTileChar(cx, cz);
        if (ch === 'G' || this.downgradeSet.has(key)) {
          this.revealEnemy(e, '旧链路');
        }

        // 蠕虫首次穿过直通节点时复制同伴
        if (e.type === 'worm' && !e.isClone && ch === 'N') {
          const ns = this.nodeStates.get(key);
          if (ns && !ns.isolatedBy && !e.passedNodes.has(key)) {
            e.passedNodes.add(key);
            if (e.passedNodes.size === 1) {
              newSpawns.push({
                type: 'worm',
                entryKey: e.entryKey,
                x: e.x - e.vx * 0.35,
                z: e.z - e.vz * 0.35,
                isClone: true,
                path: e.path.slice(),
                pathIdx: e.pathIdx,
              });
              this.spawnVfx('worm_split', e.x, 0.35, e.z, 0.8, 0.38, '#ef4444');
              this.emitSound('worm_split', e.x, e.z);
            }
          }
        }
      }

      // 加壳器周期性护盾投射
      if (e.type === 'packer') {
        e.specialTimer -= dt;
        if (e.specialTimer <= 0) {
          e.specialTimer = ENEMY_CATALOG.packer.shieldInterval;
          const rad = ENEMY_CATALOG.packer.shieldRadius;
          const sh = ENEMY_CATALOG.packer.shieldPower;
          for (const ally of this.enemies) {
            if (!ally.alive) continue;
            if (Math.hypot(ally.x - e.x, ally.z - e.z) <= rad) {
              ally.shield = Math.max(ally.shield, sh);
              ally.maxShield = Math.max(ally.maxShield, sh);
            }
          }
          this.spawnVfx('packer_shield', e.x, 0.45, e.z, rad, 0.55, '#facc15');
          this.emitSound('packer_shield', e.x, e.z);
        }
      }

      // 勒索者远程边走边加密攻击塔（优先攻击射程内的蜜罐）
      if (e.type === 'ransom') {
        e.attackTimer -= dt;
        if (e.attackTimer <= 0) {
          const range = ENEMY_CATALOG.ransom.attackRange;
          const inRange = this.towers.filter(
            (t) => t.alive && Math.hypot(t.x - e.x, t.z - e.z) <= Math.max(range, t.tauntRadius || 0)
          );
          // 优先选择在蜜罐诱敌半径内或射程内的蜜罐
          let target = inRange.find((t) => t.type === 'honeypot');
          if (!target) {
            const direct = inRange.filter((t) => Math.hypot(t.x - e.x, t.z - e.z) <= range);
            direct.sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
            target = direct[0];
          }
          if (target) {
            e.attackTimer = e.attackInterval;
            e.lungeAnim = 1.0;
            const atkDmg = e.atk * (1 - e.weakenFactor);
            this.projectiles.push({
              id: this.nextEntityId++,
              kind: 'encrypt_bolt',
              sx: e.x,
              sy: 0.65,
              sz: e.z,
              x: e.x,
              y: 0.65,
              z: e.z,
              tx: target.x,
              ty: 0.55,
              tz: target.z,
              targetTowerId: target.id,
              progress: 0,
              speed: 4.0,
              color: '#d946ef',
              damage: atkDmg,
              encryptDuration: ENEMY_CATALOG.ransom.encryptDuration,
              sourceEnemyId: e.id,
            });
            this.emitSound('ransom_shot', e.x, e.z);
          } else {
            e.attackTimer = 0.25;
          }
        }
      }

      // Boss 专属阶段与地形技能
      if (e.isBoss) {
        this.updateBossBehavior(e, dt, newSpawns);
      }

      // 洪泛团寻找并冲击附近被隔离的交换节点
      if (e.type === 'flood' && !e.blockingTowerId) {
        if (!e.bashedNodeKey) {
          let bestNs = null;
          let bestAdj = null;
          for (const ns of this.nodeStates.values()) {
            if (!ns.isolatedBy) continue;
            if (Math.hypot(ns.x - e.x, ns.z - e.z) <= 6.2) {
              const adj = this.findReachableAdjacentToNode(Math.round(e.x), Math.round(e.z), ns.x, ns.z);
              if (adj && adj.cost <= 9.5 && (!bestAdj || adj.cost < bestAdj.cost)) {
                bestNs = ns;
                bestAdj = adj;
              }
            }
          }
          if (bestNs && bestAdj) {
            e.bashedNodeKey = bestNs.key;
            e.path = bestAdj.path;
            e.pathIdx = 0;
          }
        }

        if (e.bashedNodeKey) {
          const ns = this.nodeStates.get(e.bashedNodeKey);
          if (!ns || !ns.isolatedBy) {
            e.bashedNodeKey = null;
            const res = findShortestPathToExits(this.map, Math.round(e.x), Math.round(e.z), this.blockedSet, this.downgradeSet);
            if (res.reachable) {
              e.path = res.path;
              e.pathIdx = 0;
            }
          } else if (Math.hypot(ns.x - e.x, ns.z - e.z) <= 1.25) {
            // 到达节点旁可通行侧，重击节点塔或隔离器！
            e.yaw = Math.atan2(ns.x - e.x, ns.z - e.z);
            e.attackTimer -= dt;
            if (e.attackTimer <= 0) {
              e.attackTimer = e.attackInterval;
              e.lungeAnim = 1.0;
              const dmg = e.atk * (1 - e.weakenFactor) * ENEMY_CATALOG.flood.nodeBonus;
              if (ns.isolatedBy === 'isolator') {
                this.damageNodeIsolator(ns, dmg);
              } else {
                const nt = this.getTowerById(ns.towerId);
                if (nt) this.damageTower(nt, dmg, e, false, 0);
              }
              this.spawnVfx('node_bash', (e.x + ns.x) * 0.5, 0.45, (e.z + ns.z) * 0.5, 0.75, 0.28, '#f97316');
              this.emitSound('node_bash', ns.x, ns.z);
            }
            continue;
          }
        }
      }

      // 被防御塔阻挡时的近战交战
      if (e.blockingTowerId) {
        const bt = this.getTowerById(e.blockingTowerId);
        if (bt && bt.alive) {
          e.yaw = Math.atan2(bt.x - e.x, bt.z - e.z);
          if (e.atk > 0) {
            e.attackTimer -= dt;
            if (e.attackTimer <= 0) {
              e.attackTimer = e.attackInterval;
              e.lungeAnim = 1.0;
              const dmg = e.atk * (1 - e.weakenFactor);
              this.damageTower(bt, dmg, e, false, 0);
              this.spawnVfx('melee_spark', (e.x + bt.x) * 0.5, 0.4, (e.z + bt.z) * 0.5, 0.45, 0.2, '#f97316');
            }
          }
          continue;
        } else {
          e.blockingTowerId = null;
        }
      }

      // 移动推进
      let tileSpeedMult = 1.0;
      if (!e.flying) {
        const sp = getTileSpeed(this.map, Math.round(e.x), Math.round(e.z), this.blockedSet, this.downgradeSet);
        tileSpeedMult = sp > 0 ? sp : 0.65;
      }
      const effSpeed = e.speed * tileSpeedMult * (1 - e.slowFactor);
      e.walkCycle += effSpeed * dt * 5.2;

      if (e.flying) {
        const exitCoord = this.map.exits[e.targetExitKey];
        const dx = exitCoord.x - e.x;
        const dz = exitCoord.z - e.z;
        const dist = Math.hypot(dx, dz);
        if (dist <= 0.25) {
          this.onEnemyReachExit(e);
          continue;
        }
        e.vx = dx / dist;
        e.vz = dz / dist;
        e.yaw = Math.atan2(e.vx, e.vz);
        e.x += e.vx * effSpeed * dt;
        e.z += e.vz * effSpeed * dt;
      } else {
        if (!e.path || e.path.length === 0) {
          const res = findShortestPathToExits(this.map, Math.round(e.x), Math.round(e.z), this.blockedSet, this.downgradeSet);
          if (res.reachable) {
            e.path = res.path;
            e.pathIdx = 0;
            e.targetExitKey = res.exitKey;
          }
        }
        if (e.path && e.pathIdx < e.path.length) {
          let moveLeft = effSpeed * dt;
          while (moveLeft > 0 && e.pathIdx < e.path.length) {
            const wp = e.path[e.pathIdx];
            const dx = wp.x - e.x;
            const dz = wp.z - e.z;
            const dist = Math.hypot(dx, dz);
            if (dist <= moveLeft + 0.02) {
              e.x = wp.x;
              e.z = wp.z;
              moveLeft -= dist;
              e.pathIdx++;
            } else {
              e.vx = dx / dist;
              e.vz = dz / dist;
              e.yaw = Math.atan2(e.vx, e.vz);
              e.x += e.vx * moveLeft;
              e.z += e.vz * moveLeft;
              moveLeft = 0;
            }
          }
        }
        // 检查是否抵达出口
        const exitCoord = this.map.exits[e.targetExitKey];
        if (exitCoord && Math.hypot(e.x - exitCoord.x, e.z - exitCoord.z) <= 0.3) {
          this.onEnemyReachExit(e);
        } else if (e.path && e.pathIdx >= e.path.length) {
          // 如果洪泛团走到了攻击目标旁则等待下一帧判定；否则检查任意出口
          if (!e.bashedNodeKey) {
            for (const [ek, ex] of Object.entries(this.map.exits)) {
              if (Math.hypot(e.x - ex.x, e.z - ex.z) <= 0.45) {
                e.targetExitKey = ek;
                this.onEnemyReachExit(e);
                break;
              }
            }
          }
        }
      }
    }

    // 合并蠕虫复制 / Boss 召唤体
    for (const sp of newSpawns) {
      const clone = this.spawnEnemy(sp.type, sp.entryKey, { x: sp.x, z: sp.z }, sp.isClone);
      if (sp.path && sp.path.length > 0) {
        clone.path = sp.path;
        clone.pathIdx = sp.pathIdx;
      }
      if (sp.cloaked !== undefined) clone.cloaked = sp.cloaked;
    }

    this.enemies = this.enemies.filter((e) => e.alive);
  }

  updateBossBehavior(boss, dt, newSpawns) {
    const hpRatio = boss.hp / boss.maxHp;

    if (boss.type === 'boss_puppet') {
      // 万傀：洪峰冲击已隔离节点 + 血量 < 55% 切换阶段释放蠕虫群
      if (boss.bossPhase === 1 && hpRatio <= 0.55) {
        boss.bossPhase = 2;
        this.spawnVfx('boss_phase', boss.x, 0.7, boss.z, 2.5, 0.85, '#f43f5e');
        this.spawnFloatingText(boss.x, 2.1, boss.z, '万傀二阶段：僵尸蠕虫倾泻!', '#f43f5e');
        this.pushLog('一级告警', '「万傀」进入超载阶段，放出成群蠕虫冲击防线！');
        this.emitSound('boss_phase', boss.x, boss.z);
        for (let i = 0; i < 4; i++) {
          newSpawns.push({
            type: 'worm',
            entryKey: boss.entryKey,
            x: boss.x + (i % 2 === 0 ? -0.15 : 0.15),
            z: boss.z - i * 0.22,
            isClone: false,
            path: boss.path.slice(),
            pathIdx: boss.pathIdx,
          });
        }
      }
      boss.specialTimer -= dt;
      if (boss.specialTimer <= 0) {
        boss.specialTimer = boss.bossPhase === 2 ? 6.5 : 8.0;
        const isolated = Array.from(this.nodeStates.values()).filter((ns) => ns.isolatedBy);
        if (isolated.length > 0) {
          const targetNs = isolated[0];
          this.bossWarnings.push({
            id: this.nextEntityId++,
            kind: 'flood_surge',
            x: targetNs.x,
            z: targetNs.z,
            timer: 2.2,
            maxTimer: 2.2,
            label: '万傀洪峰预警',
            ownerId: boss.id,
          });
          this.pushLog('预警', `万傀正在锁定 ${targetNs.name} 蓄力「洪峰」冲击！`);
        }
      }
    } else if (boss.type === 'boss_mirage') {
      // 蜃楼：伪路由黑洞 + 血量 < 50% 路由风暴破盾+召唤伪热点
      if (boss.bossPhase === 1 && hpRatio <= 0.50) {
        boss.bossPhase = 2;
        this.spawnVfx('boss_phase', boss.x, 0.7, boss.z, 3.6, 0.9, '#2dd4bf');
        this.spawnFloatingText(boss.x, 2.1, boss.z, '蜃楼二阶段：路由风暴!', '#2dd4bf');
        this.pushLog('一级告警', '「蜃楼」发动「路由风暴」，削弱周围友塔护盾并释放伪热点！');
        this.emitSound('boss_phase', boss.x, boss.z);
        for (const t of this.towers) {
          if (t.alive && Math.hypot(t.x - boss.x, t.z - boss.z) <= 4.0) {
            t.shield = Math.max(0, t.shield - 160);
            this.damageTower(t, 65, boss, true, 0);
          }
        }
        for (let i = 0; i < 3; i++) {
          newSpawns.push({ type: 'hotspot', entryKey: boss.entryKey, x: this.map.entries[boss.entryKey].x, z: this.map.entries[boss.entryKey].z, isClone: false });
        }
      }
      boss.specialTimer -= dt;
      if (boss.specialTimer <= 0) {
        boss.specialTimer = 8.5;
        // 寻找前方 2~5 步的安全非封死链路格放置伪路由黑洞
        const cand = this.pickSafeBossHazardTile(boss);
        if (cand) {
          this.bossWarnings.push({
            id: this.nextEntityId++,
            kind: 'blackhole',
            x: cand.x,
            z: cand.z,
            timer: 2.3,
            maxTimer: 2.3,
            label: '伪路由黑洞预警',
            ownerId: boss.id,
          });
          this.pushLog('预警', `蜃楼将在 (${cand.x},${cand.z}) 生成临时伪路由黑洞，准备改道！`);
        }
      }
    } else if (boss.type === 'boss_lurk') {
      // 蛰影：三阶段 潜伏(>70%) -> 提权(70%..35%) -> 破坏(<35%)
      if (boss.bossPhase === 1 && hpRatio <= 0.70) {
        boss.bossPhase = 2;
        boss.cloaked = false;
        boss.revealed = true;
        boss.armorReduction = 0.35;
        this.spawnVfx('boss_phase', boss.x, 0.7, boss.z, 2.8, 0.9, '#fb7185');
        this.spawnFloatingText(boss.x, 2.2, boss.z, '蛰影二阶段：提权强化!', '#fb7185');
        this.pushLog('一级告警', '「蛰影」进入「提权」阶段：护甲强化 35% 并释放木马突袭！');
        this.emitSound('boss_phase', boss.x, boss.z);
        for (let i = 0; i < 2; i++) {
          newSpawns.push({
            type: 'trojan',
            entryKey: boss.entryKey,
            x: boss.x,
            z: boss.z - i * 0.25,
            isClone: false,
            path: boss.path.slice(),
            pathIdx: boss.pathIdx,
          });
        }
      } else if (boss.bossPhase === 2 && hpRatio <= 0.35) {
        boss.bossPhase = 3;
        boss.armorReduction = 0.22;
        this.spawnVfx('boss_phase', boss.x, 0.7, boss.z, 3.0, 0.95, '#ef4444');
        this.spawnFloatingText(boss.x, 2.2, boss.z, '蛰影三阶段：破坏运维环!', '#ef4444');
        this.pushLog('一级告警', '「蛰影」进入最终「破坏」阶段，正在锁定前方一段运维环！');
        this.emitSound('boss_phase', boss.x, boss.z);
        const cand = this.pickSafeBossHazardTile(boss);
        if (cand) {
          this.bossWarnings.push({
            id: this.nextEntityId++,
            kind: 'lockdown',
            x: cand.x,
            z: cand.z,
            timer: 2.1,
            maxTimer: 2.1,
            label: '运维环锁死预警',
            ownerId: boss.id,
          });
        }
      }
      if (boss.bossPhase === 3) {
        boss.specialTimer -= dt;
        if (boss.specialTimer <= 0) {
          boss.specialTimer = 9.5;
          const cand = this.pickSafeBossHazardTile(boss);
          if (cand) {
            this.bossWarnings.push({
              id: this.nextEntityId++,
              kind: 'lockdown',
              x: cand.x,
              z: cand.z,
              timer: 2.1,
              maxTimer: 2.1,
              label: '运维环锁死预警',
              ownerId: boss.id,
            });
          }
        }
      }
    }
  }

  pickSafeBossHazardTile(boss) {
    if (!boss.path || boss.path.length === 0) return null;
    for (let offset = 2; offset <= 5; offset++) {
      const idx = boss.pathIdx + offset;
      if (idx >= boss.path.length - 1) break;
      const cell = boss.path[idx];
      const ch = this.getTileChar(cell.x, cell.z);
      if (ch !== 'L' && ch !== 'G') continue;
      if (this.getTowerAt(cell.x, cell.z)) continue;
      if (this.bossWarnings.some((w) => w.x === cell.x && w.z === cell.z)) continue;
      const conn = evaluateBlockConnectivity(
        this.map,
        this.blockedSet,
        this.downgradeSet,
        tileKey(cell.x, cell.z),
        this.routesByEntry,
        this.enemies
      );
      if (conn.ok) return cell;
    }
    return null;
  }

  onEnemyReachExit(enemy) {
    if (!enemy.alive) return;
    enemy.alive = false;
    const def = ENEMY_CATALOG[enemy.type];
    const loss = def.integrityLoss || 1;
    this.integrity = Math.max(0, this.integrity - loss);
    const exit = this.map.exits[enemy.targetExitKey] || Object.values(this.map.exits)[0];
    this.spawnVfx('core_breach', exit.x, 0.5, exit.z, 1.5, 0.55, '#ef4444');
    this.spawnFloatingText(exit.x, 1.5, exit.z, `中枢完整度 -${loss}`, '#ef4444');
    this.pushLog('失陷', `${enemy.name} 侵入「${exit.label}」，中枢完整度下降 ${loss} 点！`);
    this.emitSound('core_breach', exit.x, exit.z);
  }

  updateProjectilesAndVfx(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.progress += p.speed * dt;
      if (p.kind === 'rail_beam') {
        if (p.progress >= 1.0) this.projectiles.splice(i, 1);
        continue;
      }

      if (p.targetId) {
        const te = this.enemies.find((e) => e.id === p.targetId && e.alive);
        if (te) {
          p.tx = te.x;
          p.ty = te.y + 0.25;
          p.tz = te.z;
        }
      } else if (p.targetTowerId) {
        const tt = this.getTowerById(p.targetTowerId);
        if (tt) {
          p.tx = tt.x;
          p.ty = 0.55;
          p.tz = tt.z;
        }
      }

      const t = Math.min(1, p.progress);
      p.x = p.sx + (p.tx - p.sx) * t;
      p.y = p.sy + (p.ty - p.sy) * t + Math.sin(t * Math.PI) * 0.16;
      p.z = p.sz + (p.tz - p.sz) * t;

      if (p.progress >= 1.0) {
        if (p.targetId) {
          const te = this.enemies.find((e) => e.id === p.targetId && e.alive);
          if (te) {
            this.damageEnemy(te, p.damage, null, {
              slowAmount: p.slowAmount,
              slowDuration: p.slowDuration,
              weakenAtk: p.weakenAtk,
            });
          }
          this.spawnVfx('hit', p.tx, p.ty, p.tz, 0.5, 0.2, p.color);
        } else if (p.targetTowerId) {
          const tt = this.getTowerById(p.targetTowerId);
          if (tt) {
            this.damageTower(tt, p.damage, null, true, p.encryptDuration || 0);
          }
          this.spawnVfx('encrypt_hit', p.tx, p.ty, p.tz, 0.65, 0.35, '#d946ef');
        }
        this.projectiles.splice(i, 1);
      }
    }

    for (let i = this.vfx.length - 1; i >= 0; i--) {
      const v = this.vfx[i];
      v.timer -= dt;
      v.radius = v.maxRadius * (1 - Math.max(0, v.timer) / v.maxTimer);
      if (v.timer <= 0) this.vfx.splice(i, 1);
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.timer -= dt;
      ft.y += dt * 0.55;
      if (ft.timer <= 0) this.floatingTexts.splice(i, 1);
    }
  }
}
