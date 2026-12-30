// Deterministic Core Game Simulation Engine for《网络安全攻防战》
// Drives 3D combat, dynamic routing, tower upgrades/branches/skills, enemy/Boss AI,
// tactical items, statuses, business traffic streams, and battle telemetry.

import { SeededRandom, clamp, lerpAngle } from '../math/vecMat.js';
import {
  TERRAIN_CATALOG,
  TOWER_CATALOG,
  ITEM_CATALOG,
  ENEMY_CATALOG,
  BOSS_CATALOG
} from '../data/catalog.js';
import { MAPS } from '../data/maps.js';
import {
  tileKey,
  gridToWorld,
  parseMapTiles,
  isWalkableRoadType,
  getTileStepCost,
  getTileSpeedMultiplier,
  computeFlowField,
  computeEntranceRoutes,
  evaluateRoutingChange,
  findApproachPathToIsolatedNode
} from './routing.js';

const DIRS4 = [
  [0, -1], // 0: North (-Z)
  [1, 0],  // 1: East (+X)
  [0, 1],  // 2: South (+Z)
  [-1, 0]  // 3: West (-X)
];

export const CARDINAL_DIRS = [
  { index: 0, label: '北', dx: 0, dz: -1, yaw: Math.PI },
  { index: 1, label: '东', dx: 1, dz: 0, yaw: Math.PI * 0.5 },
  { index: 2, label: '南', dx: 0, dz: 1, yaw: 0 },
  { index: 3, label: '西', dx: -1, dz: 0, yaw: -Math.PI * 0.5 }
];

export class GameState {
  constructor(sound = null) {
    this.sound = sound;
    this.rng = new SeededRandom(0x72c0ffee);
    this.nextEntityId = 1;
    this.seenEnemies = new Set();

    this.mapId = 'intranet';
    this.mapDef = MAPS.intranet;
    this.tiles = [];
    this.tileByKey = new Map();

    this.simTime = 0;
    this.paused = false;
    this.speed = 1; // 1 or 2
    this.phase = 'playing'; // 'playing' | 'victory' | 'defeat'
    this.demoMode = false;
    this.exportMode = false;

    this.compute = 185;
    this.intel = 26;
    this.integrity = 20;
    this.maxIntegrity = 20;

    this.currentWaveIndex = 0; // 0-based into mapDef.waves
    this.waveState = 'prep';   // 'prep' | 'spawning' | 'clearing' | 'done'
    this.prepTimer = 6.0;
    this.waveElapsed = 0;
    this.spawnQueues = [];

    this.flow = null;
    this.routes = {};
    this.routeFlashTimers = {}; // entranceId -> remaining flash seconds

    this.towers = [];
    this.towerByTile = new Map();
    this.enemies = [];
    this.projectiles = [];
    this.beams = [];       // Transient visual attack/heal tethers { from, to, color, width, ttl, maxTtl, kind }
    this.pulses = [];      // Expanding 3D rings / shockwaves / scan cones
    this.particles = [];   // 3D debris/sparks
    this.popups = [];      // World-space floating combat text
    this.telegraphs = [];  // Boss pre-warning markers { col, row, kind, timer, maxTimer, bossId, label }
    this.businessPackets = []; // Ambient normal business traffic flowing along current routes

    this.itemCooldowns = { isolator: 0, downgrade: 0, restore: 0 };
    this.computeTrickleAcc = 0;
    this.businessSpawnAcc = 0;

    this.selected = null; // { kind: 'tower' | 'enemy' | 'tile', id?, col?, row? }
    this.preview = null;  // Live hover/drag deployment or item preview state
    this.rejectMarker = null; // { col, row, timer, blockedEntrances, strandedEnemies, message }

    this.logs = [];
    this.bannerAlert = null; // { text, level, timer }
    this.stats = this._freshStats();

    this.loadMap('intranet');
  }

  _freshStats() {
    return {
      enemiesKilled: 0,
      bossesKilled: 0,
      routesChanged: 0,
      nodesIsolatedCount: 0,
      intelEarnedNodes: 0,
      towersDeployed: 0,
      towersLost: 0,
      integrityLost: 0
    };
  }

  loadMap(mapId, seed = 0x72c0ffee) {
    const def = MAPS[mapId] || MAPS.intranet;
    this.rng.setSeed(seed);
    this.nextEntityId = 1;
    this.seenEnemies.clear();

    this.mapId = def.id;
    this.mapDef = def;
    const parsed = parseMapTiles(def);
    this.tiles = parsed.tiles;
    this.tileByKey = parsed.byKey;

    this.simTime = 0;
    this.paused = false;
    this.speed = 1;
    this.phase = 'playing';

    this.compute = def.initialCompute;
    this.intel = def.initialIntel;
    this.integrity = def.initialIntegrity;
    this.maxIntegrity = def.initialIntegrity;

    this.currentWaveIndex = 0;
    this.waveState = 'prep';
    this.prepTimer = def.waves[0]?.prepTime || 7;
    this.waveElapsed = 0;
    this.spawnQueues = [];

    this.towers = [];
    this.towerByTile.clear();
    this.enemies = [];
    this.projectiles = [];
    this.beams = [];
    this.pulses = [];
    this.particles = [];
    this.popups = [];
    this.telegraphs = [];
    this.businessPackets = [];
    this.routeFlashTimers = {};

    this.itemCooldowns = { isolator: 0, downgrade: 0, restore: 0 };
    this.computeTrickleAcc = 0;
    this.businessSpawnAcc = 0;

    this.selected = null;
    this.preview = null;
    this.rejectMarker = null;
    this.bannerAlert = null;
    this.logs = [];
    this.stats = this._freshStats();

    this.flow = computeFlowField(this.mapDef, this.tiles);
    this.routes = computeEntranceRoutes(this.mapDef, this.flow);

    // Seed initial ambient business traffic along active routes so battlefield looks alive immediately
    for (let i = 0; i < 10; i++) {
      this._spawnBusinessPacket(this.rng.range(0.1, 0.85));
    }

    if (this.sound) {
      this.sound.setMapStyle(def.theme.ambientStyle);
    }

    this.addLog('INFO', `[汐域守护进程] 已挂载拓扑【${def.name}】— 全入口至中枢业务链路连通正常。`);
    if (def.waves[0]?.note) {
      this.addLog('WARN', def.waves[0].note);
    }
  }

  addLog(level, text) {
    const mins = Math.floor(this.simTime / 60);
    const secs = Math.floor(this.simTime % 60);
    const stamp = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    this.logs.unshift({ id: this.nextEntityId++, stamp, level, text });
    if (this.logs.length > 28) this.logs.length = 28;
  }

  showBanner(text, level = 'warn', duration = 3.6) {
    this.bannerAlert = { text, level, timer: duration };
  }

  addPopup(wx, wy, wz, text, color = '#ffffff') {
    this.popups.push({
      id: this.nextEntityId++,
      pos: [wx, wy, wz],
      text,
      color,
      ttl: 1.35,
      maxTtl: 1.35
    });
  }

  addPulse(wx, wy, wz, radius, color, duration = 0.55, kind = 'ring') {
    this.pulses.push({
      pos: [wx, wy, wz],
      radius,
      color,
      ttl: duration,
      maxTtl: duration,
      kind
    });
  }

  addBeam(from, to, color, duration = 0.16, width = 1.0, kind = 'attack') {
    this.beams.push({
      from: [...from],
      to: [...to],
      color,
      ttl: duration,
      maxTtl: duration,
      width,
      kind
    });
  }

  spawnBurstParticles(wx, wy, wz, color, count = 10, speed = 2.4) {
    for (let i = 0; i < count; i++) {
      const ang = this.rng.range(0, Math.PI * 2);
      const elev = this.rng.range(0.25, 1.15);
      const spd = this.rng.range(speed * 0.45, speed);
      this.particles.push({
        pos: [wx, wy, wz],
        vel: [Math.cos(ang) * spd, elev * spd, Math.sin(ang) * spd],
        color,
        size: this.rng.range(0.05, 0.11),
        ttl: this.rng.range(0.32, 0.68),
        maxTtl: 0.68
      });
    }
  }

  getTile(col, row) {
    if (row < 0 || row >= this.mapDef.rows || col < 0 || col >= this.mapDef.cols) return null;
    return this.tiles[row][col];
  }

  getTowerAt(col, row) {
    return this.towerByTile.get(tileKey(col, row)) || null;
  }

  getTowerStats(tower) {
    const def = TOWER_CATALOG[tower.type];
    const lvKey = tower.branch || tower.level;
    return def.levels[lvKey] || def.levels[1];
  }

  // =========================================================================
  // PREVIEW, DEPLOYMENT, UPGRADES, SKILLS & TACTICAL ITEMS
  // =========================================================================

  /**
   * Evaluates a prospective player action without mutating state:
   * action =
   *   | { kind: 'tower', towerType, col, row, dirIndex? }
   *   | { kind: 'item', itemId, col, row }
   */
  evaluateAction(action) {
    if (!action || this.phase !== 'playing') {
      return { valid: false, reason: '当前对局已结束' };
    }
    const tile = this.getTile(action.col, action.row);
    if (!tile) return { valid: false, reason: '超出网格边界' };

    if (action.kind === 'tower') {
      const def = TOWER_CATALOG[action.towerType];
      if (!def) return { valid: false, reason: '未知设备类型' };

      if (!def.placeOn.includes(tile.type)) {
        return { valid: false, reason: `${def.name}仅可部署于：${def.placeLabel}`, tile };
      }
      if (this.getTowerAt(tile.col, tile.row)) {
        return { valid: false, reason: '该位置已部署设备', tile };
      }
      if (tile.isolatorItem) {
        return { valid: false, reason: '该交换节点正插有应急隔离器', tile };
      }

      const willIsolateNode = tile.type === 'N' && (def.id === 'firewall' || def.id === 'airgap');
      if (willIsolateNode && tile.bypassCooldown > 0) {
        return {
          valid: false,
          cooldownBlocked: true,
          reason: `节点旁路稳定冷却中（剩余 ${tile.bypassCooldown.toFixed(1)} 秒）`,
          tile
        };
      }

      const needCompute = def.costCompute;
      const needIntel = willIsolateNode ? def.nodeIntelCost : 0;
      const canAfford = this.compute >= needCompute && this.intel >= needIntel;

      let routingEval = null;
      if (willIsolateNode) {
        routingEval = evaluateRoutingChange(this.mapDef, this.tiles, this.routes, this.enemies, {
          extraBlockedKeys: new Set([tile.key])
        });
        if (!routingEval.allowed) {
          return {
            valid: false,
            connectivityBlocked: true,
            routingEval,
            tile,
            needCompute,
            needIntel,
            reason:
              routingEval.blockedEntrances.length > 0
                ? `拒绝隔离：将完全封死入口 ${routingEval.blockedEntrances.join('/')} 至中枢的连通！`
                : '拒绝隔离：将导致场上地面敌人无路可走！'
          };
        }
      }

      if (!canAfford) {
        const lack = this.compute < needCompute ? `算力不足（需 ${needCompute}）` : `情报不足（隔离节点需 ${needIntel} 情报）`;
        return {
          valid: false,
          affordBlocked: true,
          routingEval,
          tile,
          needCompute,
          needIntel,
          reason: lack
        };
      }

      return {
        valid: true,
        kind: 'tower',
        towerType: def.id,
        tile,
        dirIndex: action.dirIndex ?? 2,
        willIsolateNode,
        needCompute,
        needIntel,
        routingEval
      };
    }

    if (action.kind === 'item') {
      const item = ITEM_CATALOG[action.itemId];
      if (!item) return { valid: false, reason: '未知道具' };
      const cd = this.itemCooldowns[item.id] || 0;
      if (cd > 0.05) {
        return { valid: false, reason: `${item.name}冷却中（${cd.toFixed(1)}s）`, tile };
      }

      if (item.id === 'isolator') {
        if (tile.type !== 'N') {
          return { valid: false, reason: '应急隔离器仅可投放在直通交换节点上', tile };
        }
        if (tile.isolated || this.getTowerAt(tile.col, tile.row)) {
          return { valid: false, reason: '该交换节点已处于隔离或占用状态', tile };
        }
        if (tile.bypassCooldown > 0) {
          return {
            valid: false,
            cooldownBlocked: true,
            reason: `节点旁路稳定冷却中（剩余 ${tile.bypassCooldown.toFixed(1)} 秒）`,
            tile
          };
        }
        const routingEval = evaluateRoutingChange(this.mapDef, this.tiles, this.routes, this.enemies, {
          extraBlockedKeys: new Set([tile.key])
        });
        if (!routingEval.allowed) {
          return {
            valid: false,
            connectivityBlocked: true,
            routingEval,
            tile,
            reason:
              routingEval.blockedEntrances.length > 0
                ? `拒绝投放：将完全封死入口 ${routingEval.blockedEntrances.join('/')} 的业务路由！`
                : '拒绝投放：将封死场上地面敌人通路！'
          };
        }
        if (this.intel < item.cost) {
          return { valid: false, affordBlocked: true, routingEval, tile, reason: `情报不足（需 ${item.cost} 情报）` };
        }
        return { valid: true, kind: 'item', itemId: 'isolator', tile, routingEval };
      }

      if (item.id === 'downgrade') {
        if (tile.type !== 'L' && tile.type !== 'O' && tile.type !== 'N') {
          return { valid: false, reason: '协议降级需投放在链路区域', tile };
        }
        const affectedTiles = this._collectDowngradeTiles(tile.col, tile.row, item.radius);
        if (affectedTiles.length === 0) {
          return { valid: false, reason: '范围内无有效链路', tile };
        }
        const extraDowngradeKeys = new Set(affectedTiles.map((t) => t.key));
        const routingEval = evaluateRoutingChange(this.mapDef, this.tiles, this.routes, this.enemies, {
          extraDowngradeKeys
        });
        if (this.intel < item.cost) {
          return {
            valid: false,
            affordBlocked: true,
            affectedTiles,
            routingEval,
            tile,
            reason: `情报不足（需 ${item.cost} 情报）`
          };
        }
        return {
          valid: true,
          kind: 'item',
          itemId: 'downgrade',
          tile,
          affectedTiles,
          routingEval
        };
      }

      if (item.id === 'restore') {
        const tower = this.getTowerAt(tile.col, tile.row);
        if (!tower) {
          return { valid: false, reason: '备份还原需指定一座己方塔', tile };
        }
        if (this.compute < item.cost) {
          return { valid: false, affordBlocked: true, tile, tower, reason: `算力不足（需 ${item.cost} 算力）` };
        }
        return { valid: true, kind: 'item', itemId: 'restore', tile, tower };
      }
    }

    return { valid: false, reason: '无效指令' };
  }

  _collectDowngradeTiles(centerCol, centerRow, radius) {
    const out = [];
    const rSq = radius * radius;
    for (let r = 0; r < this.mapDef.rows; r++) {
      for (let c = 0; c < this.mapDef.cols; c++) {
        const dc = c - centerCol;
        const dr = r - centerRow;
        if (dc * dc + dr * dr <= rSq) {
          const t = this.tiles[r][c];
          if (t.type === 'L' || t.type === 'O' || (t.type === 'N' && !t.isolated)) {
            out.push(t);
          }
        }
      }
    }
    return out;
  }

  setPreview(action) {
    if (!action) {
      this.preview = null;
      return null;
    }
    const res = this.evaluateAction(action);
    this.preview = { ...action, eval: res };
    return res;
  }

  deployTower(towerType, col, row, dirIndex = 2) {
    const res = this.evaluateAction({ kind: 'tower', towerType, col, row, dirIndex });
    if (!res.valid) {
      this._handleRejectedAction(col, row, res);
      return { ok: false, reason: res.reason };
    }

    const def = TOWER_CATALOG[towerType];
    const lv1 = def.levels[1];
    const tile = res.tile;
    const dir = CARDINAL_DIRS[dirIndex % 4] || CARDINAL_DIRS[2];

    this.compute -= res.needCompute;
    this.intel -= res.needIntel;

    const baseY = tile.type === 'P' ? 0.42 : tile.type === 'N' ? 0.08 : 0.0;
    const worldPos = gridToWorld(this.mapDef, col, row, baseY);

    const tower = {
      id: this.nextEntityId++,
      type: towerType,
      col,
      row,
      tileKey: tile.key,
      onNode: tile.type === 'N',
      pos: worldPos,
      level: 1,
      branch: null, // '2A' | '2B'
      hp: lv1.maxHp,
      maxHp: lv1.maxHp,
      shield: 0,
      shieldTimer: 0,
      encryptTimer: 0,
      spentCompute: res.needCompute,
      dirIndex: dir.index,
      yaw: dir.yaw,
      targetYaw: dir.yaw,
      attackCooldown: 0.15,
      skillCooldown: 0,
      skillActiveTimer: 0,
      recoil: 0,
      hitFlash: 0,
      deployAnim: 1.0,
      intelHoldAcc: 0,
      blockedEnemyIds: [],
      kills: 0,
      totalHealed: 0
    };

    this.towers.push(tower);
    this.towerByTile.set(tile.key, tower);
    this.stats.towersDeployed++;

    this.addPulse(worldPos[0], worldPos[1] + 0.06, worldPos[2], 0.85, def.color, 0.5, 'ring');

    if (res.willIsolateNode) {
      tile.isolated = true;
      this.stats.nodesIsolatedCount++;
      this._pushEnemiesOffIsolatedTile(tile);
      this.recalculateRoutes(`部署${def.name}隔离【${tile.nodeName || '交换节点'}】`);
      this.sound?.play('isolate');
    } else {
      this.addLog('INFO', `[部署] ${def.name} 已上线于 (${col}, ${row})。`);
      this.sound?.play('deploy');
    }

    this.selected = { kind: 'tower', id: tower.id };
    this.preview = null;
    return { ok: true, tower };
  }

  upgradeTower(towerId, branchKey = null) {
    const tower = this.towers.find((t) => t.id === towerId);
    if (!tower || this.phase !== 'playing') return { ok: false, reason: '未找到目标设备' };
    if (tower.level >= 2) return { ok: false, reason: '该设备已达最高等级' };

    const def = TOWER_CATALOG[tower.type];
    const lv1 = def.levels[1];
    let targetSpec = null;

    if (lv1.upgradeBranches) {
      if (!branchKey || !lv1.upgradeBranches.includes(branchKey)) {
        return { ok: false, reason: '请选择升级分支（2A 或 2B）' };
      }
      targetSpec = def.levels[branchKey];
    } else {
      targetSpec = def.levels[2];
    }

    const costC = targetSpec.upgradeCompute ?? lv1.upgradeCompute ?? 60;
    const costI = targetSpec.upgradeIntel ?? lv1.upgradeIntel ?? 0;

    if (this.compute < costC) {
      this.sound?.play('reject');
      return { ok: false, reason: `算力不足（需 ${costC} 算力）` };
    }
    if (this.intel < costI) {
      this.sound?.play('reject');
      return { ok: false, reason: `情报不足（选择分支需 ${costI} 情报）` };
    }

    this.compute -= costC;
    this.intel -= costI;
    tower.spentCompute += costC;
    tower.level = 2;
    tower.branch = branchKey || null;

    const hpGain = targetSpec.maxHp - tower.maxHp;
    tower.maxHp = targetSpec.maxHp;
    tower.hp = Math.min(tower.maxHp, tower.hp + Math.max(0, hpGain) + tower.maxHp * 0.25);
    tower.deployAnim = 1.0;

    this.addPulse(tower.pos[0], tower.pos[1] + 0.1, tower.pos[2], 1.1, def.accent, 0.65, 'ring');
    this.addPopup(tower.pos[0], tower.pos[1] + 1.0, tower.pos[2], `▲ ${targetSpec.label}`, def.color);
    this.addLog('INFO', `[升级] ${def.name} 已升级为【${targetSpec.label}】。`);
    this.sound?.play('upgrade');
    return { ok: true, tower };
  }

  castTowerSkill(towerId) {
    const tower = this.towers.find((t) => t.id === towerId);
    if (!tower || this.phase !== 'playing') return { ok: false, reason: '未找到设备' };
    const def = TOWER_CATALOG[tower.type];
    if (!def.skill) return { ok: false, reason: '该设备无主动技能' };
    if (tower.encryptTimer > 0) {
      this.sound?.play('reject');
      return { ok: false, reason: '设备正处于勒索加密锁定状态，无法释放技能！' };
    }
    if (tower.skillCooldown > 0.05) {
      return { ok: false, reason: `技能冷却中（${tower.skillCooldown.toFixed(1)}s）` };
    }

    const st = this.getTowerStats(tower);
    tower.skillCooldown = def.skill.cooldown;

    if (tower.type === 'honeypot') {
      const dur = tower.branch === '2A' ? 5.2 : def.skill.duration;
      tower.skillActiveTimer = dur;
      const radius = (st.tauntRange || 2.6) * 0.95;
      let caught = 0;
      for (const e of this.enemies) {
        if (e.dead || e.flying) continue;
        const d = Math.hypot(e.pos[0] - tower.pos[0], e.pos[2] - tower.pos[2]);
        if (d <= radius) {
          e.snareTimer = Math.max(e.snareTimer, dur);
          e.snaredById = tower.id;
          e.revealed = true;
          e.disguised = false;
          if (tower.branch === '2B') {
            this._damageEnemy(e, 78, tower, { armorIgnore: false, isAoE: true });
          }
          caught++;
        }
      }
      this.addPulse(tower.pos[0], tower.pos[1] + 0.08, tower.pos[2], radius, '#ffc83b', 0.7, 'snare');
      this.addPopup(tower.pos[0], tower.pos[1] + 1.1, tower.pos[2], `诱捕钳制 ×${caught}`, '#ffc83b');
      this.addLog('INFO', `[技能] 蜜罐发动【诱捕】，钳制周围 ${caught} 个敌方目标！`);
      this.sound?.play('snare');
      return { ok: true };
    }

    if (tower.type === 'repair') {
      const radius = st.range + 0.65;
      const shieldAmt = st.skillShield || def.skill.shieldAmount;
      tower.skillActiveTimer = 1.6;
      let cleansed = 0;
      let shielded = 0;
      for (const ally of this.towers) {
        const d = Math.hypot(ally.pos[0] - tower.pos[0], ally.pos[2] - tower.pos[2]);
        if (d <= radius) {
          if (ally.encryptTimer > 0) {
            ally.encryptTimer = 0;
            cleansed++;
          }
          ally.shield = Math.max(ally.shield, shieldAmt);
          ally.shieldTimer = def.skill.shieldDuration;
          ally.hp = Math.min(ally.maxHp, ally.hp + 65);
          shielded++;
          this.addBeam(
            [tower.pos[0], tower.pos[1] + 0.75, tower.pos[2]],
            [ally.pos[0], ally.pos[1] + 0.45, ally.pos[2]],
            '#3dff9e',
            0.55,
            1.6,
            'heal'
          );
        }
      }
      this.addPulse(tower.pos[0], tower.pos[1] + 0.2, tower.pos[2], radius, '#3dff9e', 0.85, 'sanctuary');
      this.addPopup(
        tower.pos[0],
        tower.pos[1] + 1.15,
        tower.pos[2],
        cleansed > 0 ? `冗余切换 · 解锁×${cleansed}` : `冗余切换 · 护盾×${shielded}`,
        '#3dff9e'
      );
      this.addLog(
        'INFO',
        `[技能] 修复进程释放【冗余切换】：为 ${shielded} 座设备挂载护盾，解除 ${cleansed} 处勒索加密！`
      );
      this.sound?.play('failover');
      return { ok: true };
    }

    return { ok: false, reason: '未知技能' };
  }

  retireTower(towerId) {
    const idx = this.towers.findIndex((t) => t.id === towerId);
    if (idx < 0 || this.phase !== 'playing') return { ok: false, reason: '未找到设备' };
    const tower = this.towers[idx];
    const def = TOWER_CATALOG[tower.type];
    const refund = Math.round(tower.spentCompute * 0.6);

    this.compute += refund;
    this._removeTowerInternal(tower, false);
    this.addPopup(tower.pos[0], tower.pos[1] + 0.8, tower.pos[2], `撤下 +${refund} 算力`, '#7fe7ff');
    this.addLog('INFO', `[撤下] 已回收${def.name}，返还 ${refund} 算力。`);
    this.sound?.play('retire');

    if (this.selected?.kind === 'tower' && this.selected.id === towerId) {
      this.selected = null;
    }
    return { ok: true, refund };
  }

  useItem(itemId, col, row) {
    const res = this.evaluateAction({ kind: 'item', itemId, col, row });
    if (!res.valid) {
      this._handleRejectedAction(col, row, res);
      return { ok: false, reason: res.reason };
    }

    const item = ITEM_CATALOG[itemId];
    const tile = res.tile;
    this.itemCooldowns[itemId] = item.cooldown;
    if (item.costType === 'intel') this.intel -= item.cost;
    else this.compute -= item.cost;

    const wPos = gridToWorld(this.mapDef, col, row, 0.12);

    if (itemId === 'isolator') {
      tile.isolated = true;
      tile.isolatorItem = {
        hp: item.maxHp,
        maxHp: item.maxHp,
        timer: item.duration,
        maxTimer: item.duration,
        hitFlash: 0
      };
      this._pushEnemiesOffIsolatedTile(tile);
      this.addPulse(wPos[0], wPos[1], wPos[2], 0.95, item.color, 0.6, 'ring');
      this.addPopup(wPos[0], wPos[1] + 0.9, wPos[2], '应急隔离激活', item.color);
      this.recalculateRoutes(`投放应急隔离器封锁【${tile.nodeName || '交换节点'}】`);
      this.sound?.play('isolate');
      this.preview = null;
      return { ok: true };
    }

    if (itemId === 'downgrade') {
      let revealedCount = 0;
      for (const t of res.affectedTiles) {
        t.downgradeTimer = Math.max(t.downgradeTimer, item.duration);
      }
      const affectedSet = new Set(res.affectedTiles.map((t) => t.key));
      for (const e of this.enemies) {
        if (e.dead || e.flying) continue;
        if (affectedSet.has(tileKey(e.tileCol, e.tileRow))) {
          if (!e.revealed || e.disguised) {
            e.revealed = true;
            e.disguised = false;
            revealedCount++;
          }
        }
      }
      this.addPulse(wPos[0], 0.14, wPos[2], item.radius, item.color, 0.75, 'downgrade');
      this.addPopup(
        wPos[0],
        0.95,
        wPos[2],
        revealedCount > 0 ? `协议降级 · 显形×${revealedCount}` : '协议降级生效',
        item.color
      );
      this.recalculateRoutes('协议降级区生效，通行速度改变引发路由重算');
      this.sound?.play('downgrade');
      this.preview = null;
      return { ok: true };
    }

    if (itemId === 'restore') {
      const tower = res.tower;
      const heal = Math.round(tower.maxHp * item.healRatio + item.healFlat);
      const wasEnc = tower.encryptTimer > 0;
      tower.hp = Math.min(tower.maxHp, tower.hp + heal);
      tower.encryptTimer = 0;
      this.addPulse(tower.pos[0], tower.pos[1] + 0.15, tower.pos[2], 1.0, item.color, 0.65, 'sanctuary');
      this.addPopup(
        tower.pos[0],
        tower.pos[1] + 1.05,
        tower.pos[2],
        wasEnc ? `+${heal} HP · 解除加密` : `+${heal} HP`,
        item.color
      );
      this.addLog('INFO', `[道具] 备份还原已恢复${TOWER_CATALOG[tower.type].name}${wasEnc ? '并清除勒索加密' : ''}。`);
      this.sound?.play('restore');
      this.preview = null;
      return { ok: true };
    }

    return { ok: false, reason: '未知道具' };
  }

  _handleRejectedAction(col, row, evalRes) {
    this.sound?.play('reject');
    if (evalRes?.connectivityBlocked) {
      this.rejectMarker = {
        col,
        row,
        timer: 2.8,
        blockedEntrances: evalRes.routingEval?.blockedEntrances || [],
        strandedEnemies: evalRes.routingEval?.strandedEnemies || [],
        message: evalRes.reason
      };
      this.showBanner(evalRes.reason, 'danger', 3.2);
      this.addLog('ALERT', `[路由保护] ${evalRes.reason}`);
    } else if (evalRes?.reason) {
      this.showBanner(evalRes.reason, 'warn', 2.2);
    }
  }

  _removeTowerInternal(tower, destroyedByEnemy = true) {
    this.towers = this.towers.filter((t) => t.id !== tower.id);
    this.towerByTile.delete(tower.tileKey);

    // Release any enemies blocked by this tower
    for (const e of this.enemies) {
      if (e.blockedByTowerId === tower.id) {
        e.blockedByTowerId = null;
      }
    }

    const tile = this.getTile(tower.col, tower.row);
    if (destroyedByEnemy) {
      this.stats.towersLost++;
      this.spawnBurstParticles(tower.pos[0], tower.pos[1] + 0.35, tower.pos[2], '#ff6842', 18, 3.1);
    }

    if (tile && tile.type === 'N' && tile.isolated) {
      tile.isolated = false;
      tile.bypassCooldown = 8.0;
      const msg = destroyedByEnemy
        ? `[告警] 【${tile.nodeName || '交换节点'}】上的${TOWER_CATALOG[tower.type].name}被摧毁，节点旁路直通恢复！`
        : `[路由] 【${tile.nodeName || '交换节点'}】解除隔离恢复旁路直通（8秒冷却）。`;
      this.addLog(destroyedByEnemy ? 'ALERT' : 'WARN', msg);
      if (destroyedByEnemy) {
        this.showBanner(`节点失守：${tile.nodeName || '交换节点'} 旁路直通恢复！`, 'danger', 3.4);
      }
      this.sound?.play('bypassOpen');
      this.recalculateRoutes();
    } else if (destroyedByEnemy) {
      this.addLog('ALERT', `[损毁] ${TOWER_CATALOG[tower.type].name} 在敌方火力下损毁！`);
    }
  }

  _pushEnemiesOffIsolatedTile(nodeTile) {
    // If any enemy is standing right on the newly isolated node tile, nudge its logical tile to the best reachable neighbor
    for (const e of this.enemies) {
      if (e.dead || e.flying) continue;
      if (e.tileCol === nodeTile.col && e.tileRow === nodeTile.row) {
        let best = null;
        let bestD = Infinity;
        for (const [dc, dr] of DIRS4) {
          const nc = nodeTile.col + dc;
          const nr = nodeTile.row + dr;
          const nt = this.getTile(nc, nr);
          if (nt && Number.isFinite(getTileStepCost(nt))) {
            const w = gridToWorld(this.mapDef, nc, nr, 0);
            const d = Math.hypot(e.pos[0] - w[0], e.pos[2] - w[2]);
            if (d < bestD) {
              bestD = d;
              best = nt;
            }
          }
        }
        if (best) {
          e.tileCol = best.col;
          e.tileRow = best.row;
          e.nextCol = best.col;
          e.nextRow = best.row;
        }
      }
    }
  }

  recalculateRoutes(reason = null) {
    const prevSigs = {};
    for (const ent of this.mapDef.entrances) {
      prevSigs[ent.id] = this.routes[ent.id]?.signature || '';
    }

    this.flow = computeFlowField(this.mapDef, this.tiles);
    this.routes = computeEntranceRoutes(this.mapDef, this.flow);

    const changed = [];
    for (const ent of this.mapDef.entrances) {
      const nextSig = this.routes[ent.id]?.signature || '';
      if (prevSigs[ent.id] && nextSig && prevSigs[ent.id] !== nextSig) {
        changed.push(`${ent.id}(→${this.routes[ent.id].exitId})`);
        this.routeFlashTimers[ent.id] = 2.6;
      }
    }

    if (changed.length > 0) {
      this.stats.routesChanged++;
      if (reason) {
        this.addLog('INFO', `[路由收敛] ${reason} — 改道入口：${changed.join('、')}`);
      } else {
        this.addLog('INFO', `[路由收敛] 拓扑变更，入口 ${changed.join('、')} 路线已重新收敛。`);
      }
    } else if (reason) {
      this.addLog('INFO', `[路由] ${reason}`);
    }

    // Smoothly reroute all active ground enemies from their exact current position without teleporting!
    const cols = this.mapDef.cols;
    for (const e of this.enemies) {
      if (e.dead || e.flying) continue;
      e.breachNodeTile = null;
      e.breachPath = null;

      // Determine whether enemy is closer/better served by reversing to tileCol,tileRow or continuing to nextCol,nextRow
      const curTile = this.getTile(e.tileCol, e.tileRow);
      const nxtTile = this.getTile(e.nextCol, e.nextRow);
      const curOk = curTile && Number.isFinite(getTileStepCost(curTile));
      const nxtOk = nxtTile && Number.isFinite(getTileStepCost(nxtTile));

      if (curOk && nxtOk && (e.tileCol !== e.nextCol || e.tileRow !== e.nextRow)) {
        const curCost = this.flow.dist[e.tileRow * cols + e.tileCol];
        const nxtCost = this.flow.dist[e.nextRow * cols + e.nextCol];
        const curW = gridToWorld(this.mapDef, e.tileCol, e.tileRow, 0);
        const nxtW = gridToWorld(this.mapDef, e.nextCol, e.nextRow, 0);
        const dCur = Math.hypot(e.pos[0] - curW[0], e.pos[2] - curW[2]);
        const dNxt = Math.hypot(e.pos[0] - nxtW[0], e.pos[2] - nxtW[2]);

        if (curCost + dCur + 0.05 < nxtCost + dNxt) {
          // Smooth U-turn back through curTile toward new branch!
          e.nextCol = e.tileCol;
          e.nextRow = e.tileRow;
        }
      } else if (!nxtOk && curOk) {
        e.nextCol = e.tileCol;
        e.nextRow = e.tileRow;
      } else if (curOk) {
        const idx = e.tileRow * cols + e.tileCol;
        const fc = this.flow.nextCol[idx];
        const fr = this.flow.nextRow[idx];
        if (fc >= 0) {
          e.nextCol = fc;
          e.nextRow = fr;
        }
      }
    }
  }

  // =========================================================================
  // WAVE & SPAWNING CONTROL
  // =========================================================================

  startNextWaveEarly() {
    if (this.phase !== 'playing' || this.waveState !== 'prep') return false;
    this.prepTimer = 0;
    this._beginWaveSpawning();
    return true;
  }

  _beginWaveSpawning() {
    const waveDef = this.mapDef.waves[this.currentWaveIndex];
    if (!waveDef) return;
    this.waveState = 'spawning';
    this.waveElapsed = 0;
    this.spawnQueues = waveDef.groups.map((g) => ({
      entrance: g.entrance,
      type: g.type,
      isBoss: Boolean(g.isBoss),
      remaining: g.count,
      interval: g.interval,
      nextAt: g.delay || 0
    }));

    this.addLog(
      waveDef.isBossWave || waveDef.isSurgeWave ? 'ALERT' : 'INFO',
      `[第 ${waveDef.wave}/${this.mapDef.waveCount} 波] ${waveDef.title} 入侵流量开始注入！`
    );
    if (waveDef.isBossWave) {
      this.showBanner(`⚠️ ${waveDef.title}`, 'danger', 4.2);
      this.sound?.play('bossAlert');
    } else if (waveDef.isSurgeWave) {
      this.showBanner(`⚠️ ${waveDef.title}`, 'warn', 3.8);
      this.sound?.play('bossAlert');
    }
  }

  spawnEnemy(type, entranceId, customPos = null, options = {}) {
    const isBoss = Boolean(BOSS_CATALOG[type]);
    const spec = isBoss ? BOSS_CATALOG[type] : ENEMY_CATALOG[type];
    if (!spec) return null;

    const ent = this.mapDef.entrances.find((e) => e.id === entranceId) || this.mapDef.entrances[0];
    const startCol = options.col ?? ent.col;
    const startRow = options.row ?? ent.row;
    const y = spec.flying ? 1.65 : 0.0;
    const basePos = customPos ? [...customPos] : gridToWorld(this.mapDef, startCol, startRow, y);

    // Slight lateral lane jitter for swarms so overlapping worms/packets are visually distinct
    const laneOffset = spec.flying || isBoss ? 0 : this.rng.range(-0.14, 0.14);

    let flyTargetExit = this.mapDef.exits[0];
    if (spec.flying && this.mapDef.exits.length > 1) {
      let bestD = Infinity;
      for (const ex of this.mapDef.exits) {
        const d = Math.hypot(ex.col - startCol, ex.row - startRow);
        if (d < bestD) {
          bestD = d;
          flyTargetExit = ex;
        }
      }
    }

    const cols = this.mapDef.cols;
    const idx = startRow * cols + startCol;
    const nxtC = !spec.flying && this.flow.nextCol[idx] >= 0 ? this.flow.nextCol[idx] : startCol;
    const nxtR = !spec.flying && this.flow.nextRow[idx] >= 0 ? this.flow.nextRow[idx] : startRow;

    const disguised = Boolean(spec.disguisedOnSpawn) || type === 'zheying';
    const enemy = {
      id: this.nextEntityId++,
      type,
      isBoss,
      entranceId: ent.id,
      flying: Boolean(spec.flying),
      hp: options.hp ?? spec.maxHp,
      maxHp: spec.maxHp,
      armor: spec.armor,
      speed: spec.speed,
      blockCost: spec.blockCost,
      shield: options.shield ?? 0,
      maxShield: options.shield ?? 160,
      pos: [basePos[0] + laneOffset, y, basePos[2]],
      laneOffset,
      tileCol: startCol,
      tileRow: startRow,
      nextCol: options.nextCol ?? nxtC,
      nextRow: options.nextRow ?? nxtR,
      flyExit: flyTargetExit,
      yaw: 0,
      animPhase: this.rng.range(0, Math.PI * 2),
      attackTimer: this.rng.range(0.2, 0.65),
      specialTimer: isBoss ? 4.2 : 1.8,
      subSpawnTimer: 4.0,
      stage: 1,
      sabotageDone: false,
      disguised,
      revealed: !disguised,
      hasReplicated: Boolean(options.isClone),
      isClone: Boolean(options.isClone),
      visitedNodes: new Set(),
      blockedByTowerId: null,
      breachNodeTile: null,
      breachPath: null,
      slowTimer: 0,
      slowFactor: 1.0,
      snareTimer: 0,
      snaredById: null,
      vulnTimer: 0,
      hitFlash: 0,
      attackAnim: 0,
      dead: false,
      dyingTimer: 0
    };

    // Debut notification for newly encountered threat types
    if (!this.seenEnemies.has(type) && !this.demoMode) {
      this.seenEnemies.add(type);
      this.addLog('WARN', `[威胁识别] 首次侦测到【${spec.name}】— ${spec.role}！`);
    }

    this.enemies.push(enemy);
    return enemy;
  }

  // =========================================================================
  // MAIN DETERMINISTIC SIMULATION STEP
  // =========================================================================

  step(dt) {
    if (dt <= 0) return;
    // Clamp sub-step for numerical stability
    const maxSub = 1 / 60;
    let rem = dt;
    while (rem > 1e-6) {
      const h = Math.min(rem, maxSub);
      this._stepFixed(h);
      rem -= h;
    }
  }

  _stepFixed(dt) {
    this.simTime += dt;

    // Banner & reject markers decay even at end of wave
    if (this.bannerAlert) {
      this.bannerAlert.timer -= dt;
      if (this.bannerAlert.timer <= 0) this.bannerAlert = null;
    }
    if (this.rejectMarker) {
      this.rejectMarker.timer -= dt;
      if (this.rejectMarker.timer <= 0) this.rejectMarker = null;
    }
    for (const k of Object.keys(this.routeFlashTimers)) {
      this.routeFlashTimers[k] -= dt;
      if (this.routeFlashTimers[k] <= 0) delete this.routeFlashTimers[k];
    }

    this._updateVisualEffects(dt);
    this._updateBusinessTraffic(dt);

    if (this.phase !== 'playing') return;

    // 1. Item cooldowns & passive Compute trickle
    for (const k of Object.keys(this.itemCooldowns)) {
      if (this.itemCooldowns[k] > 0) {
        this.itemCooldowns[k] = Math.max(0, this.itemCooldowns[k] - dt);
      }
    }

    if (this.waveState === 'spawning' || this.waveState === 'clearing') {
      this.computeTrickleAcc += dt * 3.2;
      if (this.computeTrickleAcc >= 1) {
        const gain = Math.floor(this.computeTrickleAcc);
        this.compute += gain;
        this.computeTrickleAcc -= gain;
      }
    }

    // 2. Tile timers: Bypass cooldown, Protocol Downgrade, Emergency Isolator, Boss Locks
    let needRouteRefresh = false;
    let routeRefreshReason = null;

    for (let r = 0; r < this.mapDef.rows; r++) {
      for (let c = 0; c < this.mapDef.cols; c++) {
        const t = this.tiles[r][c];
        if (t.bypassCooldown > 0) {
          t.bypassCooldown = Math.max(0, t.bypassCooldown - dt);
        }
        if (t.downgradeTimer > 0) {
          t.downgradeTimer -= dt;
          if (t.downgradeTimer <= 0) {
            t.downgradeTimer = 0;
            needRouteRefresh = true;
            routeRefreshReason = '协议降级时效结束，链路恢复标准速率';
          }
        }
        if (t.bossLockTimer > 0) {
          t.bossLockTimer -= dt;
          if (t.bossLockTimer <= 0) {
            t.bossLockTimer = 0;
            t.bossLockKind = null;
            needRouteRefresh = true;
            routeRefreshReason = '敌方链路封锁消退，路由重新收敛';
          }
        }
        if (t.isolatorItem) {
          t.isolatorItem.hitFlash = Math.max(0, t.isolatorItem.hitFlash - dt * 4);
          t.isolatorItem.timer -= dt;
          if (t.isolatorItem.timer <= 0) {
            t.isolatorItem = null;
            t.isolated = false;
            t.bypassCooldown = 8.0;
            needRouteRefresh = true;
            routeRefreshReason = `【${t.nodeName || '交换节点'}】应急隔离器到期失效，恢复旁路直通`;
            this.sound?.play('bypassOpen');
          }
        }
      }
    }

    // 3. Boss pre-warning telegraphs execution
    for (let i = this.telegraphs.length - 1; i >= 0; i--) {
      const tg = this.telegraphs[i];
      tg.timer -= dt;
      if (tg.timer <= 0) {
        this.telegraphs.splice(i, 1);
        const changed = this._executeBossTelegraph(tg);
        if (changed) needRouteRefresh = true;
      }
    }

    if (needRouteRefresh) {
      this.recalculateRoutes(routeRefreshReason);
    }

    // 4. Wave progression & spawning
    this._updateWaves(dt);

    // 5. Update Towers (detection, blocking engagement, Intel hold generation, attacks, heals)
    this._updateTowers(dt);

    // 6. Update Enemies & Bosses (movement, rerouting, replication, Flood node-breach, Ransomware ranged, Packer shields, Boss stages)
    this._updateEnemies(dt);

    // 7. Update Projectiles
    this._updateProjectiles(dt);
  }

  _updateWaves(dt) {
    if (this.demoMode) return; // Demo director manages its own curated scenario timeline

    if (this.waveState === 'prep') {
      this.prepTimer -= dt;
      if (this.prepTimer <= 0) {
        this._beginWaveSpawning();
      }
      return;
    }

    if (this.waveState === 'spawning') {
      this.waveElapsed += dt;
      let anyRemaining = false;
      for (const q of this.spawnQueues) {
        if (q.remaining <= 0) continue;
        anyRemaining = true;
        if (this.waveElapsed >= q.nextAt) {
          this.spawnEnemy(q.type, q.entrance);
          q.remaining--;
          q.nextAt += q.interval;
        }
      }
      if (!anyRemaining) {
        this.waveState = 'clearing';
      }
    }

    if (this.waveState === 'clearing') {
      const aliveCount = this.enemies.filter((e) => !e.dead).length;
      if (aliveCount === 0) {
        const finishedWave = this.mapDef.waves[this.currentWaveIndex];
        const bonusIntel = finishedWave?.intelBonus || 6;
        this.intel += bonusIntel;
        this.compute += 28;
        this.addLog('INFO', `[波次完成] 第 ${finishedWave.wave} 波威胁肃清！获得 +${bonusIntel} 情报、+28 算力。`);

        if (this.currentWaveIndex + 1 >= this.mapDef.waves.length) {
          this.waveState = 'done';
          this.phase = 'victory';
          this.showBanner('🎉 入侵阻断成功 — 汐域中枢安全！', 'success', 8);
          this.addLog('INFO', '[事件报告] 蛰影全部波次已被守护进程击退，全域业务连通完好。');
          this.sound?.play('victory');
        } else {
          this.currentWaveIndex++;
          this.waveState = 'prep';
          const nextWave = this.mapDef.waves[this.currentWaveIndex];
          this.prepTimer = nextWave.prepTime || 8;
          if (nextWave.note) {
            this.addLog('WARN', nextWave.note);
          }
        }
      }
    }
  }

  _updateTowers(dt) {
    const activeCombat = this.enemies.some((e) => !e.dead);

    // Clean stale blocked IDs first
    for (const tower of this.towers) {
      tower.blockedEnemyIds = tower.blockedEnemyIds.filter((id) => {
        const e = this.enemies.find((en) => en.id === id);
        return e && !e.dead && e.blockedByTowerId === tower.id;
      });
    }

    for (const tower of this.towers) {
      const def = TOWER_CATALOG[tower.type];
      const st = this.getTowerStats(tower);

      tower.deployAnim = Math.max(0, tower.deployAnim - dt * 2.6);
      tower.recoil = Math.max(0, tower.recoil - dt * 4.2);
      tower.hitFlash = Math.max(0, tower.hitFlash - dt * 4.5);
      if (tower.skillCooldown > 0) tower.skillCooldown = Math.max(0, tower.skillCooldown - dt);
      if (tower.skillActiveTimer > 0) tower.skillActiveTimer = Math.max(0, tower.skillActiveTimer - dt);

      if (tower.shieldTimer > 0) {
        tower.shieldTimer -= dt;
        if (tower.shieldTimer <= 0) {
          tower.shield = 0;
          tower.shieldTimer = 0;
        }
      }

      if (tower.encryptTimer > 0) {
        tower.encryptTimer = Math.max(0, tower.encryptTimer - dt);
      }

      // Passive self-repair on Lv2 Air-Gap Gate
      if (st.passiveRegen && tower.hp < tower.maxHp) {
        tower.hp = Math.min(tower.maxHp, tower.hp + st.passiveRegen * dt);
      }

      // Intel generation from actively holding an isolated Exchange Node during combat!
      if (tower.onNode && activeCombat) {
        tower.intelHoldAcc += dt;
        if (tower.intelHoldAcc >= 5.0) {
          tower.intelHoldAcc -= 5.0;
          this.intel += 2;
          this.stats.intelEarnedNodes += 2;
          this.addPopup(tower.pos[0], tower.pos[1] + 0.95, tower.pos[2], '+2 情报 (固守节点)', '#6be4ff');
        }
      }

      // Blocking engagement (works EVEN while Encrypted — 2.8.3: "加密...不解除阻挡或节点隔离")
      if (st.blockCap > 0) {
        let usedCap = 0;
        for (const id of tower.blockedEnemyIds) {
          const be = this.enemies.find((en) => en.id === id);
          if (be) usedCap += be.blockCost;
        }

        const engageRadius = tower.onNode ? 1.18 : 0.64;
        for (const e of this.enemies) {
          if (e.dead || e.flying || e.blockedByTowerId) continue;
          if (usedCap + e.blockCost > st.blockCap) continue;
          const d = Math.hypot(e.pos[0] - tower.pos[0], e.pos[2] - tower.pos[2]);
          if (d <= engageRadius) {
            e.blockedByTowerId = tower.id;
            tower.blockedEnemyIds.push(e.id);
            usedCap += e.blockCost;
            // Blocking immediately reveals disguised Trojans & Stealth Zheying!
            if (!e.revealed || e.disguised) {
              this._revealEnemy(e, '阻挡识破');
            }
          }
        }
      }

      // Honeypot Lv2A passive slow & active snare drain
      if (tower.type === 'honeypot') {
        const tRange = st.tauntRange || 2.5;
        for (const e of this.enemies) {
          if (e.dead || e.flying) continue;
          const d = Math.hypot(e.pos[0] - tower.pos[0], e.pos[2] - tower.pos[2]);
          if (st.auraSlow && d <= tRange) {
            e.slowTimer = Math.max(e.slowTimer, 0.25);
            e.slowFactor = Math.min(e.slowFactor, 1 - st.auraSlow);
          }
          if (e.snareTimer > 0 && e.snaredById === tower.id && tower.encryptTimer <= 0) {
            const dps = st.snareDps || 30;
            this._damageEnemy(e, dps * dt, tower, { isDot: true, isAoE: true });
          }
        }
      }

      // Encrypted towers stop attacking, detecting, and healing!
      if (tower.encryptTimer > 0) continue;

      // Sandbox continuous detection sweep
      if (tower.type === 'sandbox') {
        const detR = st.detectRange || 2.85;
        for (const e of this.enemies) {
          if (e.dead || e.flying) continue;
          const d = Math.hypot(e.pos[0] - tower.pos[0], e.pos[2] - tower.pos[2]);
          if (d <= detR) {
            if (!e.revealed || e.disguised) {
              this._revealEnemy(e, '沙箱显形');
            }
            if (st.vulnBonus) {
              e.vulnTimer = Math.max(e.vulnTimer, 1.5);
            }
          }
        }
      }

      // Attack / Heal cooldown
      if (!st.attackInterval) continue;
      tower.attackCooldown -= dt;
      if (tower.attackCooldown > 0) continue;

      // Repair Daemon healing
      if (tower.type === 'repair') {
        const candidates = [];
        for (const ally of this.towers) {
          if (ally.id === tower.id) continue;
          if (ally.hp >= ally.maxHp - 0.5) continue;
          const d = Math.hypot(ally.pos[0] - tower.pos[0], ally.pos[2] - tower.pos[2]);
          if (d <= st.range) {
            candidates.push({ ally, ratio: ally.hp / ally.maxHp });
          }
        }
        if (candidates.length > 0) {
          candidates.sort((a, b) => a.ratio - b.ratio);
          const count = Math.min(st.healTargets || 1, candidates.length);
          for (let i = 0; i < count; i++) {
            const target = candidates[i].ally;
            const actual = Math.min(target.maxHp - target.hp, st.healAmount);
            target.hp += actual;
            tower.totalHealed += actual;
            tower.targetYaw = Math.atan2(target.pos[0] - tower.pos[0], target.pos[2] - tower.pos[2]);
            this.addBeam(
              [tower.pos[0], tower.pos[1] + 0.72, tower.pos[2]],
              [target.pos[0], target.pos[1] + 0.38, target.pos[2]],
              '#3dff9e',
              0.24,
              1.25,
              'heal'
            );
          }
          tower.recoil = 0.6;
          tower.attackCooldown = st.attackInterval;
          this.sound?.play('repair');
        }
        continue;
      }

      // Offensive Towers: pick valid enemy closest to Exit along route!
      const target = this._selectTowerTarget(tower, st);
      if (!target) continue;

      tower.targetYaw = Math.atan2(target.pos[0] - tower.pos[0], target.pos[2] - tower.pos[2]);
      tower.yaw = lerpAngle(tower.yaw, tower.targetYaw, 0.55);
      tower.recoil = 1.0;
      tower.attackCooldown = st.attackInterval;

      if (tower.type === 'firewall' || tower.type === 'honeypot') {
        this._damageEnemy(target, st.damage, tower, { isAoE: Boolean(st.splashRadius) });
        if (st.splashRadius) {
          for (const other of this.enemies) {
            if (other.id === target.id || other.dead || other.flying) continue;
            if (Math.hypot(other.pos[0] - target.pos[0], other.pos[2] - target.pos[2]) <= st.splashRadius) {
              this._damageEnemy(other, st.damage * 0.6, tower, { isAoE: true });
            }
          }
          this.addPulse(target.pos[0], 0.12, target.pos[2], st.splashRadius, def.color, 0.3, 'ring');
        }
        this.addBeam(
          [tower.pos[0], tower.pos[1] + 0.45, tower.pos[2]],
          [target.pos[0], target.pos[1] + 0.25, target.pos[2]],
          def.color,
          0.14,
          1.15,
          'attack'
        );
        this.sound?.play('firewall');
      } else if (tower.type === 'interceptor') {
        if (st.piercing) {
          // Branch 2A: High-energy piercing rail-beam across the entire firing line!
          const dx = target.pos[0] - tower.pos[0];
          const dz = target.pos[2] - tower.pos[2];
          const len = Math.hypot(dx, dz) || 1;
          const ux = dx / len;
          const uz = dz / len;
          const endX = tower.pos[0] + ux * st.range;
          const endZ = tower.pos[2] + uz * st.range;

          for (const e of this.enemies) {
            if (e.dead) continue;
            const rx = e.pos[0] - tower.pos[0];
            const rz = e.pos[2] - tower.pos[2];
            const proj = rx * ux + rz * uz;
            if (proj < 0 || proj > st.range + 0.3) continue;
            const perp = Math.abs(rx * uz - rz * ux);
            if (perp <= (e.isBoss ? 0.55 : 0.38)) {
              this._damageEnemy(e, st.damage, tower, {
                armorIgnore: true,
                isCollateral: e.id !== target.id
              });
            }
          }
          this.addBeam(
            [tower.pos[0], tower.pos[1] + 0.58, tower.pos[2]],
            [endX, target.pos[1] + 0.28, endZ],
            '#7ef6ff',
            0.22,
            1.8,
            'pierce'
          );
          this.sound?.play('pierce');
        } else {
          // Lv1 & Branch 2B fast bolt projectile
          this.projectiles.push({
            kind: tower.branch === '2B' ? 'suppressBolt' : 'railBolt',
            fromTowerId: tower.id,
            pos: [tower.pos[0], tower.pos[1] + 0.58, tower.pos[2]],
            targetId: target.id,
            targetPos: [...target.pos],
            speed: tower.branch === '2B' ? 14.5 : 16.0,
            damage: st.damage,
            slowFactor: st.slowFactor || 0,
            slowDuration: st.slowDuration || 0,
            shieldMultiplier: st.shieldMultiplier || 1,
            color: tower.branch === '2B' ? '#58d5ff' : '#82f0ff'
          });
          this.sound?.play('interceptor');
        }
      } else if (tower.type === 'sandbox') {
        this.projectiles.push({
          kind: 'sandboxShell',
          fromTowerId: tower.id,
          pos: [tower.pos[0], tower.pos[1] + 0.78, tower.pos[2]],
          targetId: target.id,
          targetPos: [target.pos[0], 0.12, target.pos[2]],
          speed: 8.5,
          damage: st.damage,
          aoeRadius: st.aoeRadius || 1.25,
          applyVuln: Boolean(st.vulnBonus),
          color: '#c278ff'
        });
        this.sound?.play('sandbox');
      }
    }
  }

  _selectTowerTarget(tower, st) {
    // Blocked enemies take immediate priority for blocking towers
    if (tower.blockedEnemyIds.length > 0) {
      let bestBlocked = null;
      let bestScore = Infinity;
      for (const id of tower.blockedEnemyIds) {
        const e = this.enemies.find((en) => en.id === id);
        if (e && !e.dead) {
          const score = this._enemyRemainingDist(e);
          if (score < bestScore) {
            bestScore = score;
            bestBlocked = e;
          }
        }
      }
      if (bestBlocked) return bestBlocked;
    }

    const dirInfo = CARDINAL_DIRS[tower.dirIndex % 4];
    let best = null;
    let bestDistToExit = Infinity;

    for (const e of this.enemies) {
      if (e.dead) continue;
      // Only Interceptor can hit flying Rogue Hotspots
      if (e.flying && tower.type !== 'interceptor') continue;
      // Single-target Interceptor cannot actively lock unrevealed disguised/stealth threats!
      if (tower.type === 'interceptor' && !e.revealed) continue;

      const dx = e.pos[0] - tower.pos[0];
      const dz = e.pos[2] - tower.pos[2];
      const dist = Math.hypot(dx, dz);
      if (dist > st.range) continue;

      if (tower.type === 'interceptor' && dirInfo) {
        const dot = (dx * dirInfo.dx + dz * dirInfo.dz) / (dist || 1);
        if (dot < (st.halfAngleCos ?? 0.42)) continue;
      }

      const rem = this._enemyRemainingDist(e);
      if (rem < bestDistToExit) {
        bestDistToExit = rem;
        best = e;
      }
    }
    return best;
  }

  _enemyRemainingDist(e) {
    if (e.flying && e.flyExit) {
      const exW = gridToWorld(this.mapDef, e.flyExit.col, e.flyExit.row, 1.65);
      return Math.hypot(exW[0] - e.pos[0], exW[2] - e.pos[2]);
    }
    const idx = e.tileRow * this.mapDef.cols + e.tileCol;
    const d = this.flow.dist[idx];
    return Number.isFinite(d) ? d : 999;
  }

  _revealEnemy(e, label = '显形') {
    if (e.revealed && !e.disguised) return;
    e.revealed = true;
    e.disguised = false;
    this.addPopup(e.pos[0], e.pos[1] + 0.72, e.pos[2], `◈ ${label}`, '#38f2ff');
    this.addPulse(e.pos[0], e.pos[1] + 0.12, e.pos[2], 0.55, '#38f2ff', 0.38, 'ring');
    this.sound?.play('reveal');
  }

  // =========================================================================
  // ENEMIES & BOSSES UPDATE
  // =========================================================================

  _updateEnemies(dt) {
    const cols = this.mapDef.cols;

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.dead) {
        e.dyingTimer -= dt;
        if (e.dyingTimer <= 0) {
          this.enemies.splice(i, 1);
        }
        continue;
      }

      const spec = e.isBoss ? BOSS_CATALOG[e.type] : ENEMY_CATALOG[e.type];
      e.animPhase += dt * (e.snareTimer > 0 ? 2.0 : 5.5);
      e.hitFlash = Math.max(0, e.hitFlash - dt * 4.5);
      e.attackAnim = Math.max(0, e.attackAnim - dt * 3.2);

      if (e.slowTimer > 0) {
        e.slowTimer -= dt;
        if (e.slowTimer <= 0) e.slowFactor = 1.0;
      }
      if (e.snareTimer > 0) {
        e.snareTimer = Math.max(0, e.snareTimer - dt);
      }
      if (e.vulnTimer > 0) {
        e.vulnTimer = Math.max(0, e.vulnTimer - dt);
      }

      // Check Zheying stealth re-cloaking in Stage 1 when outside Sandbox / Legacy Link / Block
      if (e.type === 'zheying' && e.stage === 1) {
        const curTile = this.getTile(e.tileCol, e.tileRow);
        const onLegacy = curTile && (curTile.type === 'O' || curTile.downgradeTimer > 0);
        const inSandbox = this.towers.some((t) => {
          if (t.type !== 'sandbox' || t.encryptTimer > 0) return false;
          const tst = this.getTowerStats(t);
          return Math.hypot(e.pos[0] - t.pos[0], e.pos[2] - t.pos[2]) <= (tst.detectRange || 2.85);
        });
        if (onLegacy || inSandbox || e.blockedByTowerId) {
          e.revealed = true;
          e.disguised = false;
        } else {
          e.revealed = false;
          e.disguised = true;
        }
      }

      // Legacy link / Protocol Downgrade reveal for Trojans
      if (!e.flying) {
        const curTile = this.getTile(e.tileCol, e.tileRow);
        if (curTile && (curTile.type === 'O' || curTile.downgradeTimer > 0)) {
          if (!e.revealed || e.disguised) {
            this._revealEnemy(e, '旧协议显形');
          }
        }
        // Worm replication on first passing through an UN-ISOLATED Exchange Node!
        if (
          e.type === 'worm' &&
          curTile &&
          curTile.type === 'N' &&
          !curTile.isolated &&
          !e.hasReplicated &&
          !e.isClone
        ) {
          e.hasReplicated = true;
          const clone = this.spawnEnemy('worm', e.entranceId, [e.pos[0] + 0.16, 0, e.pos[2] - 0.12], {
            col: e.tileCol,
            row: e.tileRow,
            nextCol: e.nextCol,
            nextRow: e.nextRow,
            isClone: true
          });
          if (clone) {
            this.addPopup(e.pos[0], 0.72, e.pos[2], '蠕虫分裂 ×2', '#ff7058');
            this.addPulse(e.pos[0], 0.1, e.pos[2], 0.65, '#ff5548', 0.4, 'ring');
            this.sound?.play('wormSplit');
          }
        }
      }

      // Packer periodic AoE shield projection
      if (e.type === 'packer') {
        e.specialTimer -= dt;
        if (e.specialTimer <= 0) {
          e.specialTimer = spec.shieldCastInterval;
          let count = 0;
          for (const ally of this.enemies) {
            if (ally.dead || ally.flying) continue;
            const d = Math.hypot(ally.pos[0] - e.pos[0], ally.pos[2] - e.pos[2]);
            if (d <= spec.shieldCastRadius) {
              ally.shield = Math.max(ally.shield, spec.shieldGrantAmount);
              ally.maxShield = Math.max(ally.maxShield, spec.shieldGrantAmount);
              count++;
            }
          }
          e.attackAnim = 1.0;
          this.addPulse(e.pos[0], 0.16, e.pos[2], spec.shieldCastRadius, '#2df2b8', 0.55, 'ring');
          if (count > 0) {
            this.addPopup(e.pos[0], 0.85, e.pos[2], `加壳护盾 ×${count}`, '#2df2b8');
          }
        }
      }

      // Boss Stage Transitions & Special Telegraph Abilities
      if (e.isBoss) {
        this._updateBossAI(e, spec, dt);
      }

      // Ransomware (and ranged Bosses Shenlou / Zheying) ranged attacks while moving!
      if (e.type === 'ransom' || (e.isBoss && spec.rangedRange && !e.blockedByTowerId)) {
        const atkSlow = e.slowTimer > 0 ? 0.68 : 1.0;
        e.attackTimer -= dt * atkSlow;
        if (e.attackTimer <= 0) {
          const targetTower = this._findEnemyRangedTowerTarget(e, spec.rangedRange || 2.85);
          if (targetTower) {
            e.attackTimer = spec.attackInterval;
            e.attackAnim = 1.0;
            this.projectiles.push({
              kind: e.type === 'ransom' ? 'ransomBolt' : 'bossBolt',
              fromEnemyId: e.id,
              pos: [e.pos[0], e.pos[1] + (e.isBoss ? 0.85 : 0.45), e.pos[2]],
              targetTowerId: targetTower.id,
              targetPos: [targetTower.pos[0], targetTower.pos[1] + 0.35, targetTower.pos[2]],
              speed: 9.2,
              damage: spec.attackDamage,
              encryptDuration: e.type === 'ransom' ? spec.encryptDuration : 0,
              color: e.type === 'ransom' ? '#ff3ec9' : spec.color
            });
          } else {
            e.attackTimer = 0.35;
          }
        }
      }

      // Melee Attack when Blocked by a Tower
      if (e.blockedByTowerId) {
        const blocker = this.towers.find((t) => t.id === e.blockedByTowerId);
        if (!blocker) {
          e.blockedByTowerId = null;
        } else {
          const targetYaw = Math.atan2(blocker.pos[0] - e.pos[0], blocker.pos[2] - e.pos[2]);
          e.yaw = lerpAngle(e.yaw, targetYaw, dt * 10);
          if (spec.attackDamage > 0) {
            const atkSlow = e.slowTimer > 0 ? 0.68 : 1.0;
            e.attackTimer -= dt * atkSlow;
            if (e.attackTimer <= 0) {
              e.attackTimer = spec.attackInterval || 1.0;
              e.attackAnim = 1.0;
              const mult = e.type === 'flood' && blocker.onNode ? spec.nodeBonusMultiplier : 1.0;
              this._damageTower(blocker, spec.attackDamage * mult, e);
            }
          }
          continue; // Blocked enemies stop advancing!
        }
      }

      // Snared enemies cannot move
      if (e.snareTimer > 0) continue;

      // Flying Rogue Hotspot movement
      if (e.flying) {
        const ex = e.flyExit || this.mapDef.exits[0];
        const goal = gridToWorld(this.mapDef, ex.col, ex.row, 1.65);
        const dx = goal[0] - e.pos[0];
        const dz = goal[2] - e.pos[2];
        const dist = Math.hypot(dx, dz);
        const effSpeed = e.speed * (e.slowTimer > 0 ? e.slowFactor : 1.0);
        if (dist <= effSpeed * dt + 0.18) {
          this._onEnemyReachedCore(e, ex);
          continue;
        }
        e.yaw = lerpAngle(e.yaw, Math.atan2(dx, dz), dt * 8);
        e.pos[0] += (dx / dist) * effSpeed * dt;
        e.pos[2] += (dz / dist) * effSpeed * dt;
        continue;
      }

      // Honeypot Taunt Pull: nearby unblocked tower-attacking enemies (`worm`, `flood`) within taunt radius steer toward Honeypot!
      if (e.type === 'worm' || e.type === 'flood') {
        const hpTarget = this._findTauntingHoneypot(e);
        if (hpTarget) {
          const dx = hpTarget.pos[0] - e.pos[0];
          const dz = hpTarget.pos[2] - e.pos[2];
          const dist = Math.hypot(dx, dz);
          if (dist <= 0.72) {
            // Attack Honeypot directly even if Honeypot blockCap is full!
            e.yaw = lerpAngle(e.yaw, Math.atan2(dx, dz), dt * 10);
            e.attackTimer -= dt;
            if (e.attackTimer <= 0) {
              e.attackTimer = spec.attackInterval;
              e.attackAnim = 1.0;
              this._damageTower(hpTarget, spec.attackDamage, e);
            }
            continue;
          }
        }
      }

      // Flood Swarm (洪泛团) Node-Breaching AI: diverge to slam nearby isolated Exchange Node!
      if (e.type === 'flood') {
        if (this._updateFloodBreachBehavior(e, spec, dt)) {
          continue;
        }
      }

      // Standard Ground Flow-Field Movement
      const curTile = this.getTile(e.tileCol, e.tileRow);
      const tileMult = getTileSpeedMultiplier(curTile);
      const stageMult = e.type === 'wankui' && e.stage >= 2 ? 1.18 : 1.0;
      const effSpeed = e.speed * tileMult * stageMult * (e.slowTimer > 0 ? e.slowFactor : 1.0);

      const nxtW = gridToWorld(this.mapDef, e.nextCol, e.nextRow, 0);
      const targetX = nxtW[0] + e.laneOffset * 0.5;
      const targetZ = nxtW[2];
      const dx = targetX - e.pos[0];
      const dz = targetZ - e.pos[2];
      const dist = Math.hypot(dx, dz);

      if (dist > 0.001) {
        e.yaw = lerpAngle(e.yaw, Math.atan2(dx, dz), dt * 11);
      }

      const stepDist = effSpeed * dt;
      if (dist <= stepDist + 0.04) {
        e.pos[0] = targetX;
        e.pos[2] = targetZ;
        e.tileCol = e.nextCol;
        e.tileRow = e.nextRow;

        const arrivedTile = this.getTile(e.tileCol, e.tileRow);
        if (arrivedTile && arrivedTile.type === 'EXIT') {
          const exMeta = this.mapDef.exits.find((x) => x.id === arrivedTile.exitId) || this.mapDef.exits[0];
          this._onEnemyReachedCore(e, exMeta);
          continue;
        }

        const idx = e.tileRow * cols + e.tileCol;
        const fc = this.flow.nextCol[idx];
        const fr = this.flow.nextRow[idx];
        if (fc >= 0) {
          e.nextCol = fc;
          e.nextRow = fr;
        }
      } else {
        e.pos[0] += (dx / dist) * stepDist;
        e.pos[2] += (dz / dist) * stepDist;
      }
    }
  }

  _updateFloodBreachBehavior(e, spec, dt) {
    // Verify current breach target is still isolated
    if (e.breachNodeTile && !e.breachNodeTile.isolated) {
      e.breachNodeTile = null;
      e.breachPath = null;
      // Pick up fresh flow field from current tile
      const idx = e.tileRow * this.mapDef.cols + e.tileCol;
      if (this.flow.nextCol[idx] >= 0) {
        e.nextCol = this.flow.nextCol[idx];
        e.nextRow = this.flow.nextRow[idx];
      }
      return false;
    }

    // Search for an isolated Exchange Node within 6.5 tiles
    if (!e.breachNodeTile) {
      let bestNode = null;
      let bestPath = null;
      let bestLen = Infinity;
      for (const n of this.mapDef.nodes) {
        const nt = this.getTile(n.col, n.row);
        if (!nt || !nt.isolated) continue;
        const manhattan = Math.abs(n.col - e.tileCol) + Math.abs(n.row - e.tileRow);
        if (manhattan > 7) continue;
        const path = findApproachPathToIsolatedNode(this.mapDef, this.tiles, e.tileCol, e.tileRow, n.col, n.row);
        if (path && path.length < bestLen && path.length <= 8) {
          bestLen = path.length;
          bestNode = nt;
          bestPath = path;
        }
      }
      if (bestNode) {
        e.breachNodeTile = bestNode;
        e.breachPath = bestPath;
      }
    }

    if (!e.breachNodeTile) return false;

    const nodeW = gridToWorld(this.mapDef, e.breachNodeTile.col, e.breachNodeTile.row, 0);
    const distToNode = Math.hypot(nodeW[0] - e.pos[0], nodeW[2] - e.pos[2]);

    // Adjacent to isolated node: SLAM IT!
    if (distToNode <= 1.18) {
      e.yaw = lerpAngle(e.yaw, Math.atan2(nodeW[0] - e.pos[0], nodeW[2] - e.pos[2]), dt * 12);
      const atkSlow = e.slowTimer > 0 ? 0.68 : 1.0;
      e.attackTimer -= dt * atkSlow;
      if (e.attackTimer <= 0) {
        e.attackTimer = spec.attackInterval;
        e.attackAnim = 1.0;
        const dmg = spec.attackDamage * spec.nodeBonusMultiplier;
        this._damageIsolatedNodeTarget(e.breachNodeTile, dmg, e);
        this.sound?.play('floodSlam');
      }
      return true;
    }

    // March along breachPath toward the accessible side of the isolated node
    if (!e.breachPath || e.breachPath.length === 0) {
      e.breachNodeTile = null;
      return false;
    }

    const wp = e.breachPath[0];
    const wpTile = this.getTile(wp.col, wp.row);
    if (!wpTile || !Number.isFinite(getTileStepCost(wpTile))) {
      e.breachNodeTile = null;
      e.breachPath = null;
      return false;
    }

    const wpW = gridToWorld(this.mapDef, wp.col, wp.row, 0);
    const dx = wpW[0] - e.pos[0];
    const dz = wpW[2] - e.pos[2];
    const dist = Math.hypot(dx, dz);
    const curTile = this.getTile(e.tileCol, e.tileRow);
    const effSpeed = e.speed * getTileSpeedMultiplier(curTile) * (e.slowTimer > 0 ? e.slowFactor : 1.0) * 1.08;

    if (dist > 0.001) e.yaw = lerpAngle(e.yaw, Math.atan2(dx, dz), dt * 11);
    if (dist <= effSpeed * dt + 0.05) {
      e.pos[0] = wpW[0];
      e.pos[2] = wpW[2];
      e.tileCol = wp.col;
      e.tileRow = wp.row;
      e.nextCol = wp.col;
      e.nextRow = wp.row;
      e.breachPath.shift();
    } else {
      e.pos[0] += (dx / dist) * effSpeed * dt;
      e.pos[2] += (dz / dist) * effSpeed * dt;
    }
    return true;
  }

  _updateBossAI(e, spec, dt) {
    const hpRatio = e.hp / e.maxHp;

    if (e.type === 'wankui') {
      if (e.stage === 1 && hpRatio <= 0.55) {
        e.stage = 2;
        this.showBanner('⚠️ 【万傀】进入二阶段：傀儡裂变，批量孵化蠕虫潮！', 'danger', 3.8);
        this.addLog('ALERT', '[BOSS阶段] 万傀展开母体天线冠，开始周期性释放蠕虫集群！');
        this.addPulse(e.pos[0], 0.3, e.pos[2], 2.2, '#ff4238', 0.8, 'ring');
        this.sound?.play('bossAlert');
      }

      e.specialTimer -= dt;
      if (e.specialTimer <= 0) {
        e.specialTimer = 7.5;
        // Find nearest isolated node to telegraph "洪峰" shockwave
        let targetNode = null;
        let bestD = Infinity;
        for (const n of this.mapDef.nodes) {
          const nt = this.getTile(n.col, n.row);
          if (!nt || !nt.isolated) continue;
          const d = Math.hypot(n.col - e.tileCol, n.row - e.tileRow);
          if (d < bestD && d <= 5.5) {
            bestD = d;
            targetNode = nt;
          }
        }
        if (targetNode) {
          this.telegraphs.push({
            col: targetNode.col,
            row: targetNode.row,
            kind: 'wankui_surge',
            bossId: e.id,
            timer: 2.2,
            maxTimer: 2.2,
            label: '洪峰冲击预警'
          });
          this.showBanner(`⚠️ 万傀锁定【${targetNode.nodeName}】蓄力“洪峰”冲击！`, 'danger', 2.4);
          this.addLog('ALERT', `[BOSS预警] 万傀将在 2.2 秒后冲击已隔离节点【${targetNode.nodeName}】！`);
          this.sound?.play('bossAlert');
        }
      }

      if (e.stage >= 2) {
        e.subSpawnTimer -= dt;
        if (e.subSpawnTimer <= 0) {
          e.subSpawnTimer = 6.2;
          for (let k = 0; k < 3; k++) {
            this.spawnEnemy(
              'worm',
              e.entranceId,
              [e.pos[0] + (k - 1) * 0.22, 0, e.pos[2] + (k % 2) * 0.16],
              { col: e.tileCol, row: e.tileRow, nextCol: e.nextCol, nextRow: e.nextRow, isClone: true }
            );
          }
          this.addPopup(e.pos[0], 1.3, e.pos[2], '傀儡裂变 +3蠕虫', '#ff5548');
          this.sound?.play('wormSplit');
        }
      }
    } else if (e.type === 'shenlou') {
      if (e.stage === 1 && hpRatio <= 0.55) {
        e.stage = 2;
        this.showBanner('⚠️ 【蜃楼】进入二阶段：路由风暴，持续瓦解友塔护盾！', 'danger', 3.8);
        this.addLog('ALERT', '[BOSS阶段] 蜃楼发动路由风暴，大幅削弱周围守方设备的能量护盾！');
        this.addPulse(e.pos[0], 0.4, e.pos[2], 3.2, '#a855ff', 0.85, 'ring');
        this.sound?.play('bossAlert');
      }

      e.specialTimer -= dt;
      if (e.specialTimer <= 0) {
        e.specialTimer = 8.5;
        const cand = this._pickSafeBossLockTile(e);
        if (cand) {
          this.telegraphs.push({
            col: cand.col,
            row: cand.row,
            kind: 'shenlou_blackhole',
            bossId: e.id,
            timer: 2.3,
            maxTimer: 2.3,
            label: '伪路由黑洞预警'
          });
          this.showBanner(`⚠️ 蜃楼预警：将在 (${cand.col}, ${cand.row}) 生成伪路由黑洞！`, 'danger', 2.5);
          this.addLog('ALERT', `[BOSS预警] 蜃楼正在前方链路 (${cand.col}, ${cand.row}) 投射伪路由黑洞信标！`);
          this.sound?.play('bossAlert');
        }
      }

      if (e.stage >= 2) {
        e.subSpawnTimer -= dt;
        if (e.subSpawnTimer <= 0) {
          e.subSpawnTimer = 5.2;
          let hitShields = 0;
          for (const t of this.towers) {
            if (Math.hypot(t.pos[0] - e.pos[0], t.pos[2] - e.pos[2]) <= 3.5) {
              if (t.shield > 0) {
                t.shield = Math.max(0, t.shield - 260);
                hitShields++;
              }
              this._damageTower(t, 35, e);
            }
          }
          this.addPulse(e.pos[0], 0.35, e.pos[2], 3.5, '#c06cff', 0.7, 'ring');
          this.addPopup(e.pos[0], 1.35, e.pos[2], hitShields > 0 ? `路由风暴 · 破盾×${hitShields}` : '路由风暴', '#c06cff');
        }
      }
    } else if (e.type === 'zheying') {
      if (e.stage === 1 && hpRatio <= 0.68) {
        e.stage = 2;
        e.armor = 26;
        e.revealed = true;
        e.disguised = false;
        this.showBanner('⚠️ 【蛰影】进入阶段二【提权】：重甲展开并投放伪装木马！', 'danger', 3.8);
        this.addLog('ALERT', '[BOSS阶段] 蛰影完成提权！护甲强化并召唤伪装木马协同突进！');
        this.addPulse(e.pos[0], 0.35, e.pos[2], 2.4, '#ffb830', 0.8, 'ring');
        this.sound?.play('bossAlert');
        for (let k = 0; k < 2; k++) {
          this.spawnEnemy('trojan', e.entranceId, [e.pos[0] + (k ? 0.2 : -0.2), 0, e.pos[2]], {
            col: e.tileCol,
            row: e.tileRow,
            nextCol: e.nextCol,
            nextRow: e.nextRow
          });
        }
      }

      if (e.stage === 2) {
        e.subSpawnTimer -= dt;
        if (e.subSpawnTimer <= 0) {
          e.subSpawnTimer = 6.5;
          this.spawnEnemy('trojan', e.entranceId, [e.pos[0], 0, e.pos[2]], {
            col: e.tileCol,
            row: e.tileRow,
            nextCol: e.nextCol,
            nextRow: e.nextRow
          });
        }
      }

      if (e.stage < 3 && hpRatio <= 0.36 && !e.sabotageDone) {
        this.triggerZheyingSabotage(e);
      }
    }
  }

  triggerZheyingSabotage(boss, preferredTileCoord = null) {
    boss.stage = 3;
    boss.sabotageDone = true;
    boss.revealed = true;
    boss.disguised = false;
    boss.armor = 22;

    let cand = null;
    if (preferredTileCoord) {
      const pt = this.getTile(preferredTileCoord.col, preferredTileCoord.row);
      if (pt && this._isTileSafeForBossLock(pt)) {
        cand = pt;
      }
    }
    if (!cand) {
      cand = this._pickSafeBossLockTile(boss);
    }

    if (cand) {
      this.telegraphs.push({
        col: cand.col,
        row: cand.row,
        kind: 'zheying_sabotage',
        bossId: boss.id,
        timer: 2.1,
        maxTimer: 2.1,
        label: '运维环死锁预警'
      });
      this.showBanner(`⚠️ 【蛰影】阶段三【破坏】：即将锁死运维环 (${cand.col}, ${cand.row})！`, 'danger', 3.6);
      this.addLog('ALERT', `[BOSS预警] 蛰影进入破坏阶段，正在锁死前方运维环链路 (${cand.col}, ${cand.row})！`);
      this.sound?.play('bossAlert');
    }
  }

  _isTileSafeForBossLock(tile) {
    if (!tile || (tile.type !== 'L' && tile.type !== 'O')) return false;
    if (this.getTowerAt(tile.col, tile.row)) return false;
    const evalRes = evaluateRoutingChange(this.mapDef, this.tiles, this.routes, this.enemies, {
      extraBlockedKeys: new Set([tile.key])
    });
    return evalRes.allowed && evalRes.changedEntrances.length > 0;
  }

  _pickSafeBossLockTile(boss) {
    // Prefer a tile 1-4 steps ahead along the Boss's or active entrances' paths that changes >= 1 route without sealing connectivity
    const candidates = [];
    for (const ent of this.mapDef.entrances) {
      const r = this.routes[ent.id];
      if (!r) continue;
      for (let i = 2; i < r.points.length - 2; i++) {
        const pt = r.points[i];
        const t = this.getTile(pt.col, pt.row);
        if (t && (t.type === 'L' || t.type === 'O') && t.bossLockTimer <= 0 && !this.getTowerAt(t.col, t.row)) {
          const d = Math.hypot(t.col - boss.tileCol, t.row - boss.tileRow);
          candidates.push({ tile: t, d });
        }
      }
    }
    candidates.sort((a, b) => Math.abs(a.d - 2.2) - Math.abs(b.d - 2.2));
    const seen = new Set();
    for (const c of candidates) {
      if (seen.has(c.tile.key)) continue;
      seen.add(c.tile.key);
      if (this._isTileSafeForBossLock(c.tile)) {
        return c.tile;
      }
    }
    return null;
  }

  _executeBossTelegraph(tg) {
    const tile = this.getTile(tg.col, tg.row);
    if (!tile) return false;
    const w = gridToWorld(this.mapDef, tile.col, tile.row, 0.15);

    if (tg.kind === 'wankui_surge') {
      this.addPulse(w[0], 0.2, w[2], 1.5, '#ff4238', 0.7, 'ring');
      this.spawnBurstParticles(w[0], 0.35, w[2], '#ff5548', 16, 3.4);
      this.sound?.play('floodSlam');
      if (tile.isolatorItem) {
        tile.isolatorItem = null;
        tile.isolated = false;
        tile.bypassCooldown = 8.0;
        this.addPopup(w[0], 1.0, w[2], '洪峰冲毁隔离器！', '#ff4238');
        this.addLog('ALERT', `[洪峰破障] 万傀冲毁了【${tile.nodeName}】上的应急隔离器，道路重新贯通！`);
        return true;
      }
      const tower = this.getTowerAt(tile.col, tile.row);
      if (tower) {
        this._damageTower(tower, 440, null);
        this.addPopup(w[0], 1.05, w[2], '洪峰重创 -440!', '#ff4238');
      }
      return false;
    }

    if (tg.kind === 'shenlou_blackhole' || tg.kind === 'zheying_sabotage') {
      // Re-verify connectivity right at execution moment in case player isolated something in the meantime!
      const check = evaluateRoutingChange(this.mapDef, this.tiles, this.routes, this.enemies, {
        extraBlockedKeys: new Set([tile.key])
      });
      if (!check.allowed) {
        this.addLog('INFO', `[路由保护] 守护进程冗余协议抵消了 (${tile.col}, ${tile.row}) 的封锁企图。`);
        return false;
      }
      tile.bossLockKind = tg.kind === 'shenlou_blackhole' ? 'blackhole' : 'sabotage';
      tile.bossLockTimer = tg.kind === 'shenlou_blackhole' ? 9.5 : 14.0;
      this._pushEnemiesOffIsolatedTile(tile);
      const color = tg.kind === 'shenlou_blackhole' ? '#b35cff' : '#ff2a6d';
      this.addPulse(w[0], 0.18, w[2], 1.35, color, 0.75, 'ring');
      this.addPopup(
        w[0],
        1.0,
        w[2],
        tg.kind === 'shenlou_blackhole' ? '伪路由黑洞生成！' : '运维环链路锁死！',
        color
      );
      this.showBanner(
        tg.kind === 'shenlou_blackhole'
          ? '蜃楼生成伪路由黑洞，各入口流量被迫改道！'
          : '蛰影锁死运维环路段，入侵路线重新收敛！',
        'danger',
        3.4
      );
      this.sound?.play('isolate');
      return true;
    }
    return false;
  }

  _findTauntingHoneypot(enemy) {
    let best = null;
    let bestD = Infinity;
    for (const t of this.towers) {
      if (t.type !== 'honeypot') continue;
      const st = this.getTowerStats(t);
      const tr = st.tauntRange || 2.5;
      const d = Math.hypot(t.pos[0] - enemy.pos[0], t.pos[2] - enemy.pos[2]);
      if (d <= tr && d < bestD) {
        bestD = d;
        best = t;
      }
    }
    return best;
  }

  _findEnemyRangedTowerTarget(enemy, range) {
    let bestHoneypot = null;
    let bestHpDist = Infinity;
    let bestOther = null;
    let bestOtherScore = Infinity;

    for (const t of this.towers) {
      const d = Math.hypot(t.pos[0] - enemy.pos[0], t.pos[2] - enemy.pos[2]);
      if (d > range) continue;
      if (t.type === 'honeypot') {
        if (d < bestHpDist) {
          bestHpDist = d;
          bestHoneypot = t;
        }
      } else {
        // Prefer un-encrypted active combat/support towers closest to Ransomware
        const encPenalty = t.encryptTimer > 0 ? 1.8 : 0;
        const score = d + encPenalty;
        if (score < bestOtherScore) {
          bestOtherScore = score;
          bestOther = t;
        }
      }
    }
    return bestHoneypot || bestOther;
  }

  // =========================================================================
  // PROJECTILES & DAMAGE RESOLUTION
  // =========================================================================

  _updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];

      if (p.targetId) {
        const targetEnemy = this.enemies.find((e) => e.id === p.targetId);
        if (targetEnemy && !targetEnemy.dead) {
          p.targetPos[0] = targetEnemy.pos[0];
          p.targetPos[1] = targetEnemy.pos[1] + 0.25;
          p.targetPos[2] = targetEnemy.pos[2];
        }
      } else if (p.targetTowerId) {
        const targetTower = this.towers.find((t) => t.id === p.targetTowerId);
        if (targetTower) {
          p.targetPos[0] = targetTower.pos[0];
          p.targetPos[1] = targetTower.pos[1] + 0.38;
          p.targetPos[2] = targetTower.pos[2];
        }
      }

      const dx = p.targetPos[0] - p.pos[0];
      const dy = p.targetPos[1] - p.pos[1];
      const dz = p.targetPos[2] - p.pos[2];
      const dist = Math.hypot(dx, dy, dz);
      const step = p.speed * dt;

      if (dist <= step + 0.12) {
        this._resolveProjectileHit(p);
        this.projectiles.splice(i, 1);
      } else {
        p.pos[0] += (dx / dist) * step;
        p.pos[1] += (dy / dist) * step;
        p.pos[2] += (dz / dist) * step;
      }
    }
  }

  _resolveProjectileHit(p) {
    if (p.kind === 'railBolt' || p.kind === 'suppressBolt') {
      const tower = this.towers.find((t) => t.id === p.fromTowerId) || null;
      const target = this.enemies.find((e) => e.id === p.targetId);
      if (target && !target.dead) {
        if (p.slowFactor > 0) {
          target.slowTimer = Math.max(target.slowTimer, p.slowDuration);
          target.slowFactor = Math.min(target.slowFactor, p.slowFactor);
        }
        this._damageEnemy(target, p.damage, tower, { shieldMultiplier: p.shieldMultiplier || 1 });
        this.spawnBurstParticles(p.targetPos[0], p.targetPos[1], p.targetPos[2], p.color, 5, 1.8);
      }
      return;
    }

    if (p.kind === 'sandboxShell') {
      const tower = this.towers.find((t) => t.id === p.fromTowerId) || null;
      this.addPulse(p.targetPos[0], 0.12, p.targetPos[2], p.aoeRadius, '#b46bff', 0.45, 'ring');
      this.spawnBurstParticles(p.targetPos[0], 0.2, p.targetPos[2], '#c278ff', 10, 2.2);
      for (const e of this.enemies) {
        if (e.dead || e.flying) continue;
        if (Math.hypot(e.pos[0] - p.targetPos[0], e.pos[2] - p.targetPos[2]) <= p.aoeRadius) {
          // Sandbox AoE reveals before damaging so Sandbox NEVER triggers disguised Trojan payload explosions!
          if (!e.revealed || e.disguised) {
            this._revealEnemy(e, '沙箱显形');
          }
          if (p.applyVuln) e.vulnTimer = Math.max(e.vulnTimer, 3.5);
          this._damageEnemy(e, p.damage, tower, { isAoE: true });
        }
      }
      return;
    }

    if (p.kind === 'ransomBolt' || p.kind === 'bossBolt') {
      const tower = this.towers.find((t) => t.id === p.targetTowerId);
      const attacker = this.enemies.find((e) => e.id === p.fromEnemyId) || null;
      if (tower) {
        this._damageTower(tower, p.damage, attacker);
        if (p.encryptDuration > 0) {
          const def = TOWER_CATALOG[tower.type];
          if (def.immuneEncrypt) {
            this.addPopup(tower.pos[0], tower.pos[1] + 0.9, tower.pos[2], '免疫加密', '#ffc83b');
          } else {
            const wasEncrypted = tower.encryptTimer > 0.2;
            tower.encryptTimer = Math.max(tower.encryptTimer, p.encryptDuration);
            if (!wasEncrypted) {
              this.addPopup(tower.pos[0], tower.pos[1] + 0.95, tower.pos[2], '🔒 已被加密!', '#ff4fd8');
              this.sound?.play('encrypt');
            }
          }
        }
      }
    }
  }

  _damageEnemy(enemy, rawDamage, sourceTower = null, opts = {}) {
    if (!enemy || enemy.dead) return;
    let dmg = rawDamage;
    if (enemy.vulnTimer > 0) dmg *= 1.25;

    // Enemy energy shield absorbs first
    if (enemy.shield > 0) {
      const sDmg = dmg * (opts.shieldMultiplier || 1.0);
      if (enemy.shield >= sDmg) {
        enemy.shield -= sDmg;
        enemy.hitFlash = 0.5;
        return;
      } else {
        const leftoverRatio = (sDmg - enemy.shield) / sDmg;
        enemy.shield = 0;
        dmg *= leftoverRatio;
      }
    }

    const effArmor = opts.armorIgnore ? 0 : enemy.armor;
    const finalDmg = opts.isDot ? dmg : Math.max(dmg * 0.2, dmg - effArmor);
    enemy.hp -= finalDmg;
    if (!opts.isDot) enemy.hitFlash = 1.0;

    if (enemy.hp <= 0) {
      enemy.hp = 0;
      enemy.dead = true;
      enemy.dyingTimer = enemy.isBoss ? 1.1 : 0.48;
      if (sourceTower) sourceTower.kills++;

      const spec = enemy.isBoss ? BOSS_CATALOG[enemy.type] : ENEMY_CATALOG[enemy.type];
      this.compute += spec.rewardCompute || 10;
      if (spec.rewardIntel) {
        this.intel += spec.rewardIntel;
        this.addPopup(enemy.pos[0], enemy.pos[1] + 0.85, enemy.pos[2], `+${spec.rewardIntel} 情报`, '#6be4ff');
      }
      this.stats.enemiesKilled++;
      if (enemy.isBoss) this.stats.bossesKilled++;

      this.spawnBurstParticles(enemy.pos[0], enemy.pos[1] + 0.3, enemy.pos[2], spec.color, enemy.isBoss ? 26 : 11, 2.7);

      // Disguised Trojan killed BEFORE being revealed releases destructive payload!
      if (enemy.type === 'trojan' && !enemy.revealed) {
        const r = spec.payloadBlastRadius;
        this.addPulse(enemy.pos[0], 0.16, enemy.pos[2], r, '#ff3366', 0.7, 'ring');
        this.addPopup(enemy.pos[0], 1.1, enemy.pos[2], '💥 伪装载荷引爆!', '#ff3366');
        this.addLog('ALERT', '[载荷爆炸] 未显形木马被波及击毁，释放恶意载荷杀伤周边守塔！');
        this.sound?.play('payloadBlast');
        for (const t of this.towers) {
          if (Math.hypot(t.pos[0] - enemy.pos[0], t.pos[2] - enemy.pos[2]) <= r) {
            this._damageTower(t, spec.payloadBlastDamage, null);
          }
        }
      }
    }
  }

  _damageIsolatedNodeTarget(nodeTile, rawDamage, attacker = null) {
    const w = gridToWorld(this.mapDef, nodeTile.col, nodeTile.row, 0.25);
    if (nodeTile.isolatorItem) {
      nodeTile.isolatorItem.hp -= rawDamage;
      nodeTile.isolatorItem.hitFlash = 1.0;
      this.spawnBurstParticles(w[0], 0.3, w[2], '#ff9d2e', 7, 2.2);
      if (nodeTile.isolatorItem.hp <= 0) {
        nodeTile.isolatorItem = null;
        nodeTile.isolated = false;
        nodeTile.bypassCooldown = 8.0;
        this.addPopup(w[0], 0.95, w[2], '隔离器被冲垮！', '#ff5548');
        this.addLog('ALERT', `[节点失守] 洪泛团冲毁了【${nodeTile.nodeName}】上的应急隔离器，恢复旁路直通！`);
        this.showBanner(`节点被冲破：${nodeTile.nodeName} 旁路直通！`, 'danger', 3.2);
        this.sound?.play('bypassOpen');
        this.recalculateRoutes();
      }
      return;
    }
    const tower = this.getTowerAt(nodeTile.col, nodeTile.row);
    if (tower) {
      this._damageTower(tower, rawDamage, attacker);
    }
  }

  _damageTower(tower, rawDamage, attacker = null) {
    if (!tower) return;
    const st = this.getTowerStats(tower);
    tower.hitFlash = 1.0;

    if (attacker) {
      this.addBeam(
        [attacker.pos[0], attacker.pos[1] + 0.35, attacker.pos[2]],
        [tower.pos[0], tower.pos[1] + 0.38, tower.pos[2]],
        '#ff5a4e',
        0.16,
        1.1,
        'enemyAttack'
      );
    }

    // Honeypot Branch 2B Mirror Honey-Net reflects damage & self-heals!
    if (tower.type === 'honeypot' && st.reflectRatio && attacker && !attacker.dead) {
      this._damageEnemy(attacker, rawDamage * st.reflectRatio, tower, { armorIgnore: true });
      if (st.selfHealOnHit) {
        tower.hp = Math.min(tower.maxHp, tower.hp + st.selfHealOnHit);
      }
    }

    let dmg = Math.max(rawDamage * 0.2, rawDamage - (st.armor || 0));
    if (tower.shield > 0) {
      if (tower.shield >= dmg) {
        tower.shield -= dmg;
        return;
      } else {
        dmg -= tower.shield;
        tower.shield = 0;
      }
    }

    tower.hp -= dmg;
    if (tower.hp <= 0) {
      tower.hp = 0;
      this._removeTowerInternal(tower, true);
    }
  }

  _onEnemyReachedCore(enemy, exitMeta) {
    const spec = enemy.isBoss ? BOSS_CATALOG[enemy.type] : ENEMY_CATALOG[enemy.type];
    const loss = spec.coreDamage || 1;
    enemy.dead = true;
    enemy.dyingTimer = 0.05;

    this.integrity = Math.max(0, this.integrity - loss);
    this.stats.integrityLost += loss;
    const exW = gridToWorld(this.mapDef, exitMeta.col, exitMeta.row, 0.5);
    this.addPulse(exW[0], 0.25, exW[2], 1.4, '#ff3b5c', 0.7, 'ring');
    this.addPopup(exW[0], 1.25, exW[2], `中枢完整度 -${loss}`, '#ff3b5c');
    this.addLog('ALERT', `[入侵告警] ${spec.name}突入【${exitMeta.name}】，中枢完整度 -${loss}（剩余 ${this.integrity}）！`);
    this.sound?.play('coreHit');

    if (this.integrity <= 0 && !this.demoMode) {
      this.phase = 'defeat';
      this.showBanner('🚨 中枢完整度归零 — 汐域核心失守！', 'danger', 8);
      this.addLog('ALERT', '[事件报告] 核心数据遭到不可逆篡改，守护进程防线崩溃。');
      this.sound?.play('defeat');
    }
  }

  // =========================================================================
  // AMBIENT BUSINESS TRAFFIC & TRANSIENT VISUALS
  // =========================================================================

  _spawnBusinessPacket(initialProgress = 0) {
    const ent = this.rng.pick(this.mapDef.entrances);
    const route = this.routes[ent.id];
    if (!route || route.points.length < 2) return;
    this.businessPackets.push({
      entranceId: ent.id,
      progress: initialProgress * (route.points.length - 1),
      speed: this.rng.range(2.2, 3.1),
      lane: this.rng.range(-0.26, 0.26)
    });
  }

  _updateBusinessTraffic(dt) {
    this.businessSpawnAcc += dt;
    if (this.businessSpawnAcc >= 0.55 && this.businessPackets.length < 26) {
      this.businessSpawnAcc = 0;
      this._spawnBusinessPacket(0);
    }
    for (let i = this.businessPackets.length - 1; i >= 0; i--) {
      const bp = this.businessPackets[i];
      const route = this.routes[bp.entranceId];
      if (!route || route.points.length < 2) {
        this.businessPackets.splice(i, 1);
        continue;
      }
      bp.progress += bp.speed * dt;
      if (bp.progress >= route.points.length - 1) {
        this.businessPackets.splice(i, 1);
      }
    }
  }

  _updateVisualEffects(dt) {
    for (let i = this.beams.length - 1; i >= 0; i--) {
      this.beams[i].ttl -= dt;
      if (this.beams[i].ttl <= 0) this.beams.splice(i, 1);
    }
    for (let i = this.pulses.length - 1; i >= 0; i--) {
      this.pulses[i].ttl -= dt;
      if (this.pulses[i].ttl <= 0) this.pulses.splice(i, 1);
    }
    for (let i = this.popups.length - 1; i >= 0; i--) {
      this.popups[i].ttl -= dt;
      this.popups[i].pos[1] += dt * 0.55;
      if (this.popups[i].ttl <= 0) this.popups.splice(i, 1);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.ttl -= dt;
      if (pt.ttl <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.vel[1] -= 5.8 * dt;
      pt.pos[0] += pt.vel[0] * dt;
      pt.pos[1] = Math.max(0.02, pt.pos[1] + pt.vel[1] * dt);
      pt.pos[2] += pt.vel[2] * dt;
    }
  }
}
