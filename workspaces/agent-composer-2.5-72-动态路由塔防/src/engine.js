import { MAPS, TOWER_TYPES, ENEMY_TYPES, buildWaves, ITEMS } from "./data.js";
import { computeRoutes, pathToWorld, wouldBlockEntry, buildAdjacency, dijkstra } from "./path.js";

let uid = 1;
const nextId = () => `e${uid++}`;

export class GameEngine {
  constructor() {
    this.mapId = null;
    this.map = null;
    this.phase = "menu";
    this.waves = [];
    this.waveIndex = 0;
    this.waveTimer = 0;
    this.spawnQueue = [];
    this.time = 0;
    this.speed = 1;
    this.paused = false;
    this.compute = 80;
    this.intel = 3;
    this.integrity = 20;
    this.towers = [];
    this.enemies = [];
    this.projectiles = [];
    this.effects = [];
    this.routes = {};
    this.previewRoutes = null;
    this.blockedNodes = new Set();
    this.lockedEdges = new Set();
    this.degradedEdges = new Set();
    this.isolators = [];
    this.nodeReisolateCd = new Map();
    this.stats = { kills: 0, built: 0, leaks: 0 };
    this.selected = null;
    this.bossModifiers = {};
    this.exportMode = false;
    this.demoDriver = null;
    this.listeners = new Set();
  }

  on(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit(type, payload) {
    for (const fn of this.listeners) fn(type, payload);
  }

  startMap(mapId) {
    this.mapId = mapId;
    this.map = MAPS[mapId];
    this.waves = buildWaves(mapId);
    this.waveIndex = 0;
    this.waveTimer = 2;
    this.spawnQueue = [];
    this.time = 0;
    this.compute = 90;
    this.intel = 4;
    this.integrity = this.map.integrity;
    this.towers = [];
    this.enemies = [];
    this.projectiles = [];
    this.effects = [];
    this.blockedNodes = new Set();
    this.lockedEdges = new Set();
    this.degradedEdges = new Set();
    this.isolators = [];
    this.nodeReisolateCd = new Map();
    this.stats = { kills: 0, built: 0, leaks: 0 };
    this.bossModifiers = {};
    this.phase = "battle";
    this.refreshRoutes();
    this.emit("mapStart", { mapId });
  }

  refreshRoutes() {
    const state = {
      blockedNodes: this.blockedNodes,
      lockedEdges: this.lockedEdges,
      degradedEdges: this.degradedEdges,
    };
    this.routes = computeRoutes(this.map, state);
    for (const en of this.enemies) {
      if (en.flying) continue;
      this.assignPath(en);
    }
    this.emit("routes", { routes: this.routes });
  }

  assignPath(enemy) {
    const pathIds = this.routes[enemy.entryKey] ?? [];
    enemy.path = pathToWorld(this.map, pathIds);
    if (enemy.path.length < 2) return;
    const idx = enemy.pathIdx ?? 0;
  enemy.pathIdx = Math.min(idx, enemy.path.length - 2);
  if (enemy.edgeT === undefined) enemy.edgeT = 0;
  }

  setPreviewIsolation(nodeId, active) {
    if (!active) {
      this.previewRoutes = null;
      this.emit("preview", null);
      return;
    }
    const trial = {
      blockedNodes: new Set(this.blockedNodes),
      lockedEdges: new Set(this.lockedEdges),
      degradedEdges: new Set(this.degradedEdges),
    };
    trial.blockedNodes.add(nodeId);
    this.previewRoutes = computeRoutes(this.map, trial);
    this.emit("preview", { routes: this.previewRoutes, nodeId });
  }

  isolateNode(nodeId, opts = {}) {
    const check = wouldBlockEntry(this.map, {
      blockedNodes: this.blockedNodes,
      lockedEdges: this.lockedEdges,
      degradedEdges: this.degradedEdges,
    }, nodeId);
    if (check.blocked) {
      this.emit("toast", { msg: `操作被拒：入口 ${check.entry} 将无路可走` });
      return false;
    }
    const cd = this.nodeReisolateCd.get(nodeId) ?? 0;
    if (cd > this.time && !opts.force) {
      this.emit("toast", { msg: "节点旁路直通冷却中，暂不能再次隔离" });
      return false;
    }
    if (!opts.free && !opts.force) this.intel -= 1;
    this.blockedNodes.add(nodeId);
    this.refreshRoutes();
    this.emit("isolate", { nodeId });
    return true;
  }

  releaseNode(nodeId) {
    if (!this.blockedNodes.has(nodeId)) return;
    this.blockedNodes.delete(nodeId);
    this.nodeReisolateCd.set(nodeId, this.time + 5);
    this.refreshRoutes();
  }

  placeTower(typeId, target, facing = 0) {
    const def = TOWER_TYPES[typeId];
    if (!def) return null;
    if (this.compute < def.cost) {
      this.emit("toast", { msg: "算力不足" });
      return null;
    }
    const slot = this.resolveSlot(target);
    if (!slot) return null;
    if (slot.kind === "node" && def.on.includes("node")) {
      const check = wouldBlockEntry(this.map, {
        blockedNodes: new Set([...this.blockedNodes, slot.vertexId]),
        lockedEdges: this.lockedEdges,
        degradedEdges: this.degradedEdges,
      }, slot.vertexId);
      if (check.blocked) {
        this.emit("toast", { msg: `部署被拒：会封死入口 ${check.entry}` });
        return null;
      }
    }
    const tower = {
      id: nextId(),
      typeId,
      level: 1,
      branch: null,
      hp: def.hp,
      maxHp: def.hp,
      slot,
      facing,
      cd: 0,
      skillCd: 0,
      encrypted: false,
      lure: typeId === "honeypot",
    };
    if (slot.kind === "node" && (typeId === "firewall" || typeId === "gate")) {
      this.isolateNode(slot.vertexId, { free: typeId === "gate" });
    }
    this.compute -= def.cost;
    this.stats.built++;
    this.towers.push(tower);
    this.emit("towerPlaced", tower);
    return tower;
  }

  resolveSlot(target) {
    const { kind, id } = target;
    if (kind === "edge") {
      const e = this.map.edges.find((x) => x.id === id);
      if (!e) return null;
      const va = this.map.vertices.find((v) => v.id === e.a);
      const vb = this.map.vertices.find((v) => v.id === e.b);
      if (!va || !vb) return null;
      return {
        kind: "link",
        edgeId: id,
        x: (va.x + vb.x) / 2,
        z: (va.z + vb.z) / 2,
        y: 0.15,
      };
    }
    if (kind === "vertex") {
      const v = this.map.vertices.find((x) => x.id === id);
      if (!v) return null;
      if (v.kind === "platform") {
        return { kind: "platform", vertexId: id, x: v.x, z: v.z, y: 0.45 };
      }
      if (v.kind === "node") {
        return { kind: "node", vertexId: id, x: v.x, z: v.z, y: 0.35 };
      }
    }
    return null;
  }

  removeTower(tower) {
    const idx = this.towers.indexOf(tower);
    if (idx < 0) return;
    const def = TOWER_TYPES[tower.typeId];
    this.compute += Math.floor(def.cost * 0.6);
    if (tower.slot.kind === "node") this.releaseNode(tower.slot.vertexId);
    this.towers.splice(idx, 1);
    if (this.selected === tower) this.selected = null;
    this.emit("towerRemoved", tower);
  }

  upgradeTower(tower) {
    if (tower.level >= 2) return false;
    const cost = 30;
    if (this.compute < cost) return false;
    this.compute -= cost;
    tower.level = 2;
    tower.maxHp = Math.floor(tower.maxHp * 1.35);
    tower.hp = tower.maxHp;
    const def = TOWER_TYPES[tower.typeId];
    if (tower.typeId === "interceptor") tower.branch = tower.branch ?? "pierce";
    if (tower.typeId === "honeypot") tower.branch = tower.branch ?? "trap";
    if (def.dmg) tower.dmg = (tower.dmg ?? def.dmg) * 1.25;
    this.emit("towerUpgraded", tower);
    return true;
  }

  tick(dt) {
    if (this.exportMode && this.demoDriver) {
      return;
    }
    if (this.phase !== "battle" || this.paused) return;
    const sdt = dt * this.speed;
    this.time += sdt;
    this.tickEconomy(sdt);
    this.tickWaves(sdt);
    this.tickTowers(sdt);
    this.tickEnemies(sdt);
    this.tickProjectiles(sdt);
    this.tickIsolators(sdt);
    this.tickCooldowns(sdt);
    this.emit("tick", { time: this.time });
  }

  tickEconomy(dt) {
    this.compute += dt * 2.2;
    const held = [...this.blockedNodes].filter((n) =>
      this.towers.some((t) => t.slot.vertexId === n && t.hp > 0)
    );
    if (held.length) this.intel += dt * 0.08 * held.length;
  }

  tickCooldowns(dt) {
    for (const [k, t] of [...this.nodeReisolateCd]) {
      if (t <= this.time) this.nodeReisolateCd.delete(k);
    }
  }

  tickWaves(dt) {
    if (this.waveIndex >= this.waves.length) return;
    if (this.spawnQueue.length === 0 && this.enemies.length === 0) {
      this.waveTimer -= dt;
      if (this.waveTimer <= 0) {
        const wave = this.waves[this.waveIndex];
        this.spawnQueue = wave.spawns.map((s) => ({ ...s, t: s.delay }));
        this.emit("waveStart", { wave: this.waveIndex + 1 });
        this.waveIndex++;
        this.waveTimer = 8;
        this.intel += 1;
      }
    }
    const spawned = [];
    this.spawnQueue = this.spawnQueue.filter((s) => {
      s.t -= dt;
      if (s.t <= 0) {
        this.spawnEnemy(s.entry, s.type);
        spawned.push(s);
        return false;
      }
      return true;
    });
  }

  spawnEnemy(entryKey, typeId) {
    const def = ENEMY_TYPES[typeId];
    const ent = this.map.entries.find((e) => e.key === entryKey);
    if (!def || !ent) return;
    const v = this.map.vertices.find((x) => x.id === ent.vertex);
    const goals = this.map.exits.map((e) => e.vertex);
    const adj = buildAdjacency(this.map, {
      blockedNodes: this.blockedNodes,
      lockedEdges: this.lockedEdges,
      degradedEdges: this.degradedEdges,
    });
    const route = dijkstra(adj, ent.vertex, goals);
    const path = pathToWorld(this.map, route?.path ?? [ent.vertex]);
    const enemy = {
      id: nextId(),
      typeId,
      hp: def.hp,
      maxHp: def.hp,
      entryKey,
      flying: !!def.flying,
      stealth: !!def.stealth,
      revealed: !def.stealth,
      speed: def.speed ?? 1,
      path,
      pathIdx: 0,
      edgeT: 0,
      blockedBy: null,
      shield: def.shieldAura ? def.shieldAura : 0,
      cloned: false,
      boss: !!def.boss,
      x: v.x,
      z: v.z,
      y: def.flying ? 2 : 0.2,
      atkCd: 0,
    };
    if (typeId === "boss_zheyin") enemy.phase = "stealth";
    this.enemies.push(enemy);
    this.emit("spawn", enemy);
  }

  tickEnemies(dt) {
    for (const en of [...this.enemies]) {
      if (en.hp <= 0) continue;
      en.atkCd -= dt;
      if (en.blockedBy) {
        this.tickBlockedEnemy(en, dt);
        continue;
      }
      if (en.flying) {
        this.moveFlying(en, dt);
      } else {
        this.moveGround(en, dt);
      }
      if (en.hp <= 0) this.killEnemy(en);
    }
  }

  moveFlying(en, dt) {
    const exit = this.map.exits[0];
    const v = this.map.vertices.find((x) => x.id === exit.vertex);
    const dx = v.x - en.x;
    const dz = v.z - en.z;
    const len = Math.hypot(dx, dz) || 1;
    const step = en.speed * dt * 1.8;
    en.x += (dx / len) * step;
    en.z += (dz / len) * step;
    if (Math.hypot(dx, dz) < 0.35) this.leak(en);
  }

  moveGround(en, dt) {
    if (!en.path?.length) return;
    const i = en.pathIdx;
    if (i >= en.path.length - 1) {
      this.leak(en);
      return;
    }
    const a = en.path[i];
    const b = en.path[i + 1];
    const edge = this.map.edges.find(
      (e) => (e.a === a.id && e.b === b.id) || (e.b === a.id && e.a === b.id)
    );
    let spd = en.speed;
    if (edge?.old) spd *= 0.65;
    if (edge && this.degradedEdges.has(edge.id)) spd *= 0.65;
    if (!en.revealed && edge?.old) en.revealed = true;

    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    const step = spd * dt * 1.6;
    en.edgeT += step / len;
    en.x = a.x + dx * en.edgeT;
    en.z = a.z + dz * en.edgeT;

    const block = this.towers.find(
      (t) =>
        t.slot.kind === "link" &&
        t.slot.edgeId === edge?.id &&
        t.hp > 0 &&
        (t.typeId === "firewall" || t.typeId === "honeypot")
    );
    if (block) {
      const cap = TOWER_TYPES[block.typeId].blockCap ?? 1;
      const weight = ENEMY_TYPES[en.typeId].blockWeight ?? 1;
      if (weight <= cap) {
        en.blockedBy = block;
        return;
      }
    }

    if (en.edgeT >= 1) {
      en.pathIdx++;
      en.edgeT = 0;
      const node = en.path[en.pathIdx];
      if (node && !en.cloned && en.typeId === "worm") {
        const v = this.map.vertices.find((x) => x.id === node.id);
        if (v?.kind === "node" && !this.blockedNodes.has(v.id)) {
          this.enemies.push({
            ...en,
            id: nextId(),
            cloned: true,
            hp: en.maxHp * 0.6,
            maxHp: en.maxHp * 0.6,
          });
        }
      }
    }
  }

  tickBlockedEnemy(en, dt) {
    const tower = en.blockedBy;
    if (!tower || tower.hp <= 0) {
      en.blockedBy = null;
      return;
    }
    const def = ENEMY_TYPES[en.typeId];
    if (en.atkCd <= 0) {
      const dmg = def.melee ?? 8;
      tower.hp -= dmg;
      en.atkCd = 0.8;
      this.emit("hit", { tower, enemy: en, dmg });
      if (tower.hp <= 0) {
        this.onTowerDestroyed(tower);
        en.blockedBy = null;
      }
    }
    if (tower.typeId === "firewall" && tower.hp > 0) {
      const td = TOWER_TYPES.firewall;
      if (!tower.encrypted) tower.hp -= 0; // firewall fights back via tower tick
    }
  }

  onTowerDestroyed(tower) {
    if (tower.slot.kind === "node") this.releaseNode(tower.slot.vertexId);
    this.emit("towerDestroyed", tower);
    this.towers = this.towers.filter((t) => t !== tower);
  }

  leak(enemy) {
    this.integrity -= enemy.boss ? 5 : 1;
    this.stats.leaks++;
    this.enemies = this.enemies.filter((e) => e !== enemy);
    this.emit("leak", { enemy });
    if (this.integrity <= 0) this.endGame(false);
  }

  killEnemy(en) {
    this.enemies = this.enemies.filter((e) => e !== en);
    this.compute += en.boss ? 40 : 8;
    this.stats.kills++;
    if (en.typeId === "trojan" && !en.revealed) {
      for (const t of this.towers) {
        if (dist2(t, en) < 2.5) t.hp -= ENEMY_TYPES.trojan.payload;
      }
    }
    this.emit("kill", en);
    if (this.waveIndex >= this.waves.length && this.spawnQueue.length === 0 && this.enemies.length === 0) {
      this.endGame(true);
    }
  }

  tickTowers(dt) {
    for (const t of this.towers) {
      if (t.hp <= 0) continue;
      t.cd -= dt;
      t.skillCd -= dt;
      if (t.encrypted) continue;
      const def = TOWER_TYPES[t.typeId];
      if (t.typeId === "repair") {
        for (const o of this.towers) {
          if (o === t || o.hp <= 0) continue;
          if (dist2(t, o) <= (def.range ?? 3) ** 2) {
            o.hp = Math.min(o.maxHp, o.hp + (def.heal ?? 10) * dt);
          }
        }
        continue;
      }
      if (t.typeId === "firewall" && t.slot.kind === "link") {
        const near = this.enemies.filter((e) => e.blockedBy === t);
        if (near.length && t.cd <= 0) {
          const e = near[0];
          e.hp -= def.dmg ?? 8;
          t.cd = 0.5;
          if (e.hp <= 0) this.killEnemy(e);
        }
        continue;
      }
      if (def.roles?.includes("ranged") || def.roles?.includes("aoe")) {
        const target = this.pickTarget(t);
        if (target && t.cd <= 0) {
          this.fireAt(t, target, def);
          t.cd = t.typeId === "sandbox" ? 0.7 : 0.45;
        }
      }
    }
  }

  pickTarget(tower) {
    const def = TOWER_TYPES[tower.typeId];
    const range = def.range ?? 3;
    let best = null;
    let bestD = Infinity;
    for (const e of this.enemies) {
      if (e.hp <= 0) continue;
      if (!e.revealed && tower.typeId === "interceptor") continue;
      if (e.flying && tower.typeId !== "interceptor") continue;
      const d = dist2(tower, e);
      if (d > range * range) continue;
      if (tower.typeId === "sandbox" && e.stealth) e.revealed = true;
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  fireAt(tower, enemy, def) {
    const dmg = def.dmg ?? 10;
  enemy.hp -= dmg;
    this.projectiles.push({
      from: { x: tower.slot.x, z: tower.slot.z, y: tower.slot.y + 0.3 },
      to: { x: enemy.x, z: enemy.z, y: enemy.y },
      t: 0,
      kind: tower.typeId,
    });
    if (tower.typeId === "sandbox") {
      for (const o of this.enemies) {
        if (dist2(enemy, o) < 1.5) o.hp -= dmg * 0.5;
      }
    }
    if (enemy.hp <= 0) this.killEnemy(enemy);
    this.emit("fire", { tower, enemy });
  }

  tickProjectiles(dt) {
    this.projectiles = this.projectiles.filter((p) => {
      p.t += dt * 4;
      return p.t < 1;
    });
  }

  tickIsolators(dt) {
    this.isolators = this.isolators.filter((iso) => {
      iso.ttl -= dt;
      if (iso.ttl <= 0) {
        this.blockedNodes.delete(iso.nodeId);
        this.refreshRoutes();
        return false;
      }
      return true;
    });
  }

  useItem(itemId, target) {
    const item = ITEMS[itemId];
    if (!item) return false;
    if (item.costIntel && this.intel < item.costIntel) return false;
    if (item.costCompute && this.compute < item.costCompute) return false;
    if (itemId === "isolator" && target?.nodeId) {
      if (!this.isolateNode(target.nodeId)) return false;
      this.isolators.push({ nodeId: target.nodeId, ttl: 12 });
      this.intel -= item.costIntel;
      return true;
    }
    if (itemId === "degrade" && target?.edgeId) {
      this.degradedEdges.add(target.edgeId);
      this.intel -= item.costIntel;
      this.refreshRoutes();
      setTimeout(() => this.degradedEdges.delete(target.edgeId), 12000);
      return true;
    }
    if (itemId === "restore" && target?.tower) {
      target.tower.hp = Math.min(target.tower.maxHp, target.tower.hp + 50);
      target.tower.encrypted = false;
      this.compute -= item.costCompute;
      return true;
    }
    return false;
  }

  castSkill(tower) {
    if (tower.skillCd > 0) return false;
    if (tower.typeId === "honeypot") {
      for (const e of this.enemies) {
        if (dist2(tower, e) < 9 && !e.flying) e.speed *= 0.2;
      }
      tower.skillCd = 14;
      return true;
    }
    if (tower.typeId === "repair") {
      for (const t of this.towers) {
        if (dist2(tower, t) < 9) {
          t.shield = (t.shield ?? 0) + 30;
          t.encrypted = false;
        }
      }
      tower.skillCd = 18;
      return true;
    }
    return false;
  }

  endGame(won) {
    this.phase = won ? "victory" : "defeat";
    this.emit("end", { won, stats: { ...this.stats, integrity: this.integrity } });
  }

  /** deterministic advance for video export */
  stepExport(frame, fps) {
    const t = frame / fps;
    if (this.demoDriver) this.demoDriver(frame, fps, this);
    while (this._exportClock < t) {
      const dt = 1 / fps;
      this.tick(dt);
      this._exportClock += dt;
    }
  }
}

function dist2(a, b) {
  const ax = a.slot?.x ?? a.x;
  const az = a.slot?.z ?? a.z;
  const bx = b.slot?.x ?? b.x;
  const bz = b.slot?.z ?? b.z;
  return (ax - bx) ** 2 + (az - bz) ** 2;
}