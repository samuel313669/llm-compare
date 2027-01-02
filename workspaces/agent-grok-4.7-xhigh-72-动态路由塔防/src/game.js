import { MAPS, parseMap, keyOf } from './maps.js';
import {
  findPath, routesForEntrances, allEntrancesConnected, enemiesHavePath,
  cloneState, cellAt, isWalkable, pathSignature,
} from './path.js';
import { TOWERS, ENEMIES, ITEMS, WAVES, START, CELL_SIZE } from './config.js';

let NEXT_ID = 1;
const nid = () => NEXT_ID++;

export function createGame(mapId, opts = {}) {
  const def = MAPS[mapId];
  const map = parseMap(def);
  const g = {
    mapId, def, map,
    time: 0, speed: 1, paused: false,
    compute: START.compute, intel: START.intel, integrity: START.integrity,
    wave: 0, waveActive: false, spawnQueue: [],
    towers: [], enemies: [], shots: [], fx: [],
    isolators: [],
    isolated: new Set(),
    blocked: new Set(),
    downgraded: new Map(),
    reisoCd: new Map(),
    routes: {},
    preview: null,
    previewReject: null,
    selected: null,
    hover: null,
    placing: null,
    itemArm: null,
    itemCd: { isolator: 0, downgrade: 0, restore: 0 },
    stats: { killed: 0, leaked: 0, built: 0, reroutes: 0, dmgTaken: 0 },
    log: [],
    over: null,
    demo: !!opts.demo,
    rng: opts.seed ? mulberry(opts.seed) : Math.random,
    toast: null,
    warnCells: [],
    changedRoutes: new Set(),
  };
  recomputeRoutes(g, false);
  pushLog(g, `会话建立 · 地图 ${def.name} · 等待波次调度`);
  return g;
}

function mulberry(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

export function pushLog(g, text) {
  g.log.unshift({ t: g.time, text });
  if (g.log.length > 40) g.log.pop();
  g.toast = { text, until: g.time + 2.4 };
}

export function passState(g) {
  const down = new Set();
  for (const [k, v] of g.downgraded) if (v > 0) down.add(k);
  return { isolated: g.isolated, blocked: g.blocked, downgraded: down };
}

export function refreshIsolation(g) {
  const next = new Set();
  for (const t of g.towers) {
    if (!t.alive) continue;
    if ((t.type === 'firewall' || t.type === 'airgap') && t.onNode) next.add(keyOf(t.x, t.y));
  }
  for (const iso of g.isolators) {
    if (iso.alive) next.add(keyOf(iso.x, iso.y));
  }
  const opened = [];
  for (const k of g.isolated) if (!next.has(k)) opened.push(k);
  for (const k of opened) g.reisoCd.set(k, 4.5);
  g.isolated = next;
}

export function recomputeRoutes(g, announce) {
  refreshIsolation(g);
  const st = passState(g);
  const prev = g.routes;
  g.routes = routesForEntrances(g.map, st);
  g.changedRoutes = new Set();
  for (const ent of g.map.entrances) {
    if (pathSignature(prev[ent.id]) !== pathSignature(g.routes[ent.id])) g.changedRoutes.add(ent.id);
  }
  for (const e of g.enemies) {
    if (!e.alive || e.flying) continue;
    const r = findPath(g.map, e.cx, e.cy, st);
    if (r) {
      e.path = r.path;
      e.pi = 0;
      e.exitId = r.exitId;
    }
  }
  if (announce && g.changedRoutes.size) {
    g.stats.reroutes++;
    pushLog(g, `路由收敛 · 入口 ${[...g.changedRoutes].join('/')} 路径已更新`);
  }
}

export function canKeepConnected(g, extraIso, extraBlock) {
  const st = cloneState(passState(g));
  if (extraIso) st.isolated.add(extraIso);
  if (extraBlock) for (const k of extraBlock) st.blocked.add(k);
  if (!allEntrancesConnected(g.map, st)) return false;
  if (!enemiesHavePath(g.map, st, g.enemies)) return false;
  return true;
}

export function previewIsolate(g, x, y) {
  const k = keyOf(x, y);
  const cell = cellAt(g.map, x, y);
  if (!cell || !cell.node) return { ok: false, reason: '只能隔离交换节点' };
  if (g.isolated.has(k)) return { ok: false, reason: '该节点已隔离' };
  if ((g.reisoCd.get(k) || 0) > 0) return { ok: false, reason: '旁路直通后仍在收敛间隔' };
  if (!canKeepConnected(g, k)) {
    return { ok: false, reason: '隔离会切断入口或场上单位的通路', seal: { x, y } };
  }
  const st = cloneState(passState(g));
  st.isolated.add(k);
  return { ok: true, routes: routesForEntrances(g.map, st) };
}

function occupy(g, x, y) {
  return g.towers.find((t) => t.alive && t.x === x && t.y === y)
    || g.isolators.find((t) => t.alive && t.x === x && t.y === y);
}

export function canPlace(g, type, x, y) {
  const spec = TOWERS[type];
  const cell = cellAt(g.map, x, y);
  if (!spec || !cell) return { ok: false, reason: '无效位置' };
  if (occupy(g, x, y)) return { ok: false, reason: '位置已被占用' };
  if (g.compute < spec.cost) return { ok: false, reason: '算力不足' };
  if (type === 'firewall') {
    if (!(cell.ch === '=' || cell.ch === '~' || cell.node)) return { ok: false, reason: '防火墙只能部署在链路或节点' };
  } else if (type === 'honeypot') {
    if (!(cell.ch === '=' || cell.ch === '~')) return { ok: false, reason: '蜜罐只能部署在链路' };
  } else if (type === 'airgap') {
    if (!cell.node) return { ok: false, reason: '网闸只能部署在交换节点' };
  } else if (!cell.pad) {
    return { ok: false, reason: '该设备只能部署在平台' };
  }
  if ((type === 'firewall' && cell.node) || type === 'airgap') {
    const intel = spec.intelNode || 0;
    if (g.intel < intel) return { ok: false, reason: '情报不足，无法隔离节点' };
    const pv = previewIsolate(g, x, y);
    if (!pv.ok) return pv;
  }
  return { ok: true };
}

export function placeTower(g, type, x, y, facing = 0) {
  const chk = canPlace(g, type, x, y);
  if (!chk.ok) {
    g.previewReject = chk.seal || null;
    pushLog(g, `部署拒绝 · ${chk.reason}`);
    return null;
  }
  const spec = TOWERS[type];
  const cell = cellAt(g.map, x, y);
  g.compute -= spec.cost;
  if ((type === 'firewall' && cell.node) || type === 'airgap') g.intel -= spec.intelNode || 0;
  const t = {
    id: nid(), type, x, y, facing,
    hp: spec.hp, maxHp: spec.hp, lv: 1, branch: null,
    cd: 0, skillCd: 0, alive: true, onNode: !!cell.node,
    encrypt: 0, shield: 0, block: [],
    invested: spec.cost,
  };
  g.towers.push(t);
  g.stats.built++;
  recomputeRoutes(g, true);
  pushLog(g, `部署 ${spec.name} @ (${x},${y})`);
  g.placing = null;
  g.preview = null;
  return t;
}

export function sellTower(g, id) {
  const t = g.towers.find((x) => x.id === id);
  if (!t || !t.alive) return;
  t.alive = false;
  const refund = Math.floor(t.invested * TOWERS[t.type].sell);
  g.compute += refund;
  recomputeRoutes(g, true);
  pushLog(g, `撤下 ${TOWERS[t.type].name} · 退还算力 ${refund}`);
  if (g.selected && g.selected.kind === 'tower' && g.selected.id === id) g.selected = null;
}

export function upgradeTower(g, id, branch) {
  const t = g.towers.find((x) => x.id === id && x.alive);
  if (!t) return false;
  const spec = TOWERS[t.type];
  if (t.lv >= 2) return false;
  if (g.compute < spec.upgradeCost) { pushLog(g, '升级失败 · 算力不足'); return false; }
  if (spec.branches) {
    if (!branch || !spec.branches[branch]) { pushLog(g, '请选择升级分支'); return false; }
    if (g.intel < 8) { pushLog(g, '分支选择需要情报'); return false; }
    g.intel -= 8;
    t.branch = branch;
  }
  g.compute -= spec.upgradeCost;
  t.invested += spec.upgradeCost;
  t.lv = 2;
  t.maxHp = Math.round(t.maxHp * 1.35);
  t.hp = t.maxHp;
  pushLog(g, `${spec.name} 升级至 2 级${t.branch ? ' · ' + spec.branches[t.branch].name : ''}`);
  return true;
}

export function castSkill(g, id) {
  const t = g.towers.find((x) => x.id === id && x.alive);
  if (!t || t.encrypt > 0) { pushLog(g, '技能不可用'); return false; }
  if (t.skillCd > 0) { pushLog(g, '技能冷却中'); return false; }
  if (t.type === 'honeypot') {
    t.skillCd = TOWERS.honeypot.skillCd;
    const rad = t.branch === 'tarpit' ? 3.8 : 3.2;
    for (const e of g.enemies) {
      if (!e.alive || e.flying) continue;
      if (dist(e, t) <= rad && e.taunt === t.id) {
        e.trap = t.branch === 'tarpit' ? 3.4 : 2.2;
      }
    }
    fx(g, 'trap', t.x, t.y);
    pushLog(g, '蜜罐释放诱捕');
    return true;
  }
  if (t.type === 'repair') {
    t.skillCd = TOWERS.repair.skillCd;
    for (const o of g.towers) {
      if (!o.alive || o.id === t.id) continue;
      if (dist(o, t) <= 4.2) {
        o.shield = Math.max(o.shield, 80);
        o.encrypt = 0;
      }
    }
    fx(g, 'redund', t.x, t.y);
    pushLog(g, '修复进程执行冗余切换');
    return true;
  }
  return false;
}

export function armItem(g, id) {
  g.itemArm = id;
  g.placing = null;
}

export function useItem(g, x, y) {
  const id = g.itemArm;
  if (!id) return false;
  const spec = ITEMS[id];
  if (g.itemCd[id] > 0) { pushLog(g, '道具冷却中'); return false; }
  if (spec.res === 'intel' && g.intel < spec.cost) { pushLog(g, '情报不足'); return false; }
  if (spec.res === 'compute' && g.compute < spec.cost) { pushLog(g, '算力不足'); return false; }
  if (id === 'isolator') {
    const pv = previewIsolate(g, x, y);
    if (!pv.ok) { g.previewReject = pv.seal || { x, y }; pushLog(g, pv.reason); return false; }
    if (occupy(g, x, y)) { pushLog(g, '节点已被占用'); return false; }
    g.intel -= spec.cost;
    g.isolators.push({ id: nid(), x, y, hp: 280, maxHp: 280, life: 12, alive: true });
    g.itemCd[id] = spec.cd;
    recomputeRoutes(g, true);
    pushLog(g, `应急隔离器插入节点 (${x},${y})`);
  } else if (id === 'downgrade') {
    const cells = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const c = cellAt(g.map, x + dx, y + dy);
      if (c && (c.ch === '=' || c.ch === '~' || c.node)) cells.push(keyOf(c.x, c.y));
    }
    if (!cells.length) { pushLog(g, '请投放到链路区域'); return false; }
    g.intel -= spec.cost;
    for (const k of cells) g.downgraded.set(k, 8);
    g.itemCd[id] = spec.cd;
    recomputeRoutes(g, true);
    fx(g, 'down', x, y);
    pushLog(g, '协议降级已生效');
  } else if (id === 'restore') {
    const t = g.towers.find((o) => o.alive && o.x === x && o.y === y);
    if (!t) { pushLog(g, '请选择一座塔'); return false; }
    g.compute -= spec.cost;
    t.hp = Math.min(t.maxHp, t.hp + t.maxHp * 0.45);
    t.encrypt = 0;
    g.itemCd[id] = spec.cd;
    fx(g, 'heal', x, y);
    pushLog(g, `备份还原 · ${TOWERS[t.type].name}`);
  }
  g.itemArm = null;
  g.preview = null;
  return true;
}

export function startWave(g) {
  if (g.waveActive || g.over) return;
  const waves = WAVES[g.mapId];
  if (g.wave >= waves.length) return;
  const plan = waves[g.wave];
  g.wave += 1;
  g.waveActive = true;
  g.spawnQueue = [];
  for (const grp of plan) {
    for (let i = 0; i < grp.n; i++) {
      g.spawnQueue.push({ t: g.time + grp.t + i * grp.gap, type: grp.type, gate: grp.gate });
    }
  }
  g.spawnQueue.sort((a, b) => a.t - b.t);
  g.intel += 3;
  pushLog(g, `波次 ${g.wave}/${waves.length} 开始 · 流量预报已更新`);
  if (plan.some((p) => ENEMIES[p.type]?.boss)) pushLog(g, `高级持续性威胁接近 · ${ENEMIES[plan.find((p) => ENEMIES[p.type]?.boss).type].name}`);
}

function spawnEnemy(g, type, gate, extra = {}) {
  const spec = ENEMIES[type];
  const ent = g.map.entrances.find((e) => e.id === gate) || g.map.entrances[0];
  const e = {
    id: nid(), type, gate: ent.id,
    x: ent.x, y: ent.y, cx: ent.x, cy: ent.y,
    hp: spec.hp, maxHp: spec.hp, alive: true,
    flying: !!spec.flying, path: [], pi: 0, exitId: null,
    cloned: !!extra.cloned, revealed: type !== 'trojan' && type !== 'shade',
    shield: 0, slow: 0, trap: 0, atkCd: 0, smashCd: 0,
    phase: type === 'shade' ? 1 : 0, bossCd: 4, armor: 0,
    tx: ent.x, ty: ent.y, leak: spec.leak,
  };
  if (e.flying) {
    const route = g.routes[ent.id];
    const ex = route?.exit || g.map.exits[0];
    e.exitId = ex.id;
    e.flyFrom = { x: ent.x, y: ent.y };
    e.flyTo = { x: ex.x, y: ex.y };
    e.flyU = 0;
  } else {
    const r = findPath(g.map, ent.x, ent.y, passState(g));
    if (r) { e.path = r.path; e.exitId = r.exitId; }
  }
  if (type === 'shade') e.revealed = false;
  g.enemies.push(e);
  if (!extra.silent) pushLog(g, `检出 ${spec.name} · 入口 ${ent.name}`);
  return e;
}

function dist(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

function fx(g, kind, x, y, extra = {}) {
  g.fx.push({ kind, x, y, t: 0, life: extra.life || 0.45, ...extra });
}

function hurtTower(g, t, dmg, src) {
  if (!t || !t.alive) return;
  if (t.shield > 0) {
    const a = Math.min(t.shield, dmg);
    t.shield -= a; dmg -= a;
  }
  t.hp -= dmg;
  g.stats.dmgTaken += dmg;
  fx(g, 'hitT', t.x, t.y, { src });
  if (t.hp <= 0) {
    t.alive = false;
    t.hp = 0;
    pushLog(g, `${TOWERS[t.type].name} 被摧毁 @ (${t.x},${t.y})`);
    recomputeRoutes(g, true);
  }
}

function hurtEnemy(g, e, dmg, opt = {}) {
  if (!e.alive) return;
  if (e.armor) dmg *= (1 - e.armor);
  if (e.shield > 0) {
    const a = Math.min(e.shield, dmg);
    e.shield -= a; dmg -= a;
  }
  const wasHidden = (e.type === 'trojan' || (e.type === 'shade' && e.phase === 1)) && !e.revealed;
  e.hp -= dmg;
  fx(g, 'hitE', e.x, e.y);
  if (e.hp <= 0) {
    e.alive = false;
    g.stats.killed++;
    const spec = ENEMIES[e.type];
    g.compute += spec.bounty;
    g.intel += spec.intel || 0;
    if (wasHidden && opt.aoe && e.type === 'trojan') {
      for (const t of g.towers) {
        if (t.alive && dist(t, e) <= 2.2) hurtTower(g, t, ENEMIES.trojan.payload, e);
      }
      fx(g, 'payload', e.x, e.y);
      pushLog(g, '木马载荷引爆 · 附近设备受损');
    }
    fx(g, 'die', e.x, e.y);
  }
}

function towerRange(t) {
  const spec = TOWERS[t.type];
  let r = spec.range;
  if (t.lv >= 2 && t.type === 'sandbox') r += 0.7;
  if (t.lv >= 2 && t.type === 'honeypot' && t.branch === 'mirror') r += 0.6;
  return r;
}

function inCone(t, e) {
  const spec = TOWERS.interceptor;
  const ang = Math.atan2(e.y - t.y, e.x - t.x);
  let d = ang - t.facing;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d) <= spec.cone;
}

function validTarget(t, e) {
  if (!e.alive) return false;
  if (t.type === 'interceptor') {
    if (dist(t, e) > towerRange(t)) return false;
    if (!inCone(t, e)) return false;
    if ((e.type === 'trojan' || (e.type === 'shade' && e.phase === 1)) && !e.revealed) return false;
    return true;
  }
  if (t.type === 'sandbox') {
    if (e.flying) return false;
    return dist(t, e) <= towerRange(t);
  }
  if (t.type === 'firewall' || t.type === 'honeypot') {
    if (e.flying) return false;
    return dist(t, e) <= towerRange(t) + 0.4;
  }
  return false;
}

function pickTarget(g, t) {
  let best = null;
  let bestD = 1e9;
  for (const e of g.enemies) {
    if (!validTarget(t, e)) continue;
    const remain = e.flying ? (1 - e.flyU) * 20 : Math.max(0, (e.path.length - e.pi));
    if (remain < bestD) { bestD = remain; best = e; }
  }
  return best;
}

function reveal(e) {
  if (!e.revealed) e.revealed = true;
}

function tickTowers(g, dt) {
  for (const t of g.towers) {
    if (!t.alive) continue;
    t.cd = Math.max(0, t.cd - dt);
    t.skillCd = Math.max(0, t.skillCd - dt);
    t.encrypt = Math.max(0, t.encrypt - dt);
    if (t.lv >= 2 && t.type === 'repair') t.hp = Math.min(t.maxHp, t.hp + 4 * dt);
    if (t.encrypt > 0) continue;
    const spec = TOWERS[t.type];

    if (t.type === 'honeypot') {
      for (const e of g.enemies) {
        if (!e.alive || e.flying) continue;
        if ((e.type === 'worm' || e.type === 'flood' || e.type === 'ransom' || e.type === 'wan') && dist(e, t) <= towerRange(t)) {
          e.taunt = t.id;
        }
      }
    }

    if (t.type === 'sandbox') {
      for (const e of g.enemies) {
        if (e.alive && dist(t, e) <= towerRange(t) + 0.4) reveal(e);
      }
    }

    if (t.type === 'repair') {
      if (t.cd <= 0) {
        t.cd = spec.rate;
        for (const o of g.towers) {
          if (!o.alive || o.id === t.id) continue;
          if (dist(o, t) <= towerRange(t) && o.hp < o.maxHp) {
            o.hp = Math.min(o.maxHp, o.hp + spec.heal * (t.lv >= 2 ? 1.35 : 1));
            fx(g, 'heal', o.x, o.y, { from: t });
          }
        }
      }
      continue;
    }

    if (t.type === 'airgap') continue;

    // blocking
    if ((t.type === 'firewall' || t.type === 'honeypot') && !t.onNode) {
      const cap = spec.block + (t.lv >= 2 && t.type === 'firewall' ? 1 : 0);
      t.block = t.block.filter((id) => {
        const e = g.enemies.find((x) => x.id === id);
        return e && e.alive && dist(e, t) < 0.85;
      });
      for (const e of g.enemies) {
        if (!e.alive || e.flying) continue;
        if (t.block.length >= cap) break;
        if (dist(e, t) < 0.55 && !t.block.includes(e.id) && !e.blockedBy) {
          t.block.push(e.id);
          e.blockedBy = t.id;
          reveal(e);
        }
      }
    }
    if (t.type === 'firewall' && t.onNode) {
      const cap = spec.block + (t.lv >= 2 ? 1 : 0);
      t.block = t.block.filter((id) => g.enemies.find((x) => x.id === id && x.alive));
      for (const e of g.enemies) {
        if (!e.alive || e.flying || e.blockedBy) continue;
        if (t.block.length >= cap) break;
        if (Math.abs(e.x - t.x) + Math.abs(e.y - t.y) <= 1.15) {
          t.block.push(e.id);
          e.blockedBy = t.id;
          reveal(e);
        }
      }
    }

    if (t.cd > 0) continue;
    const tgt = pickTarget(g, t);
    if (!tgt) continue;
    t.cd = spec.rate * (t.lv >= 2 ? 0.82 : 1);
    let dmg = spec.dmg * (t.lv >= 2 ? 1.35 : 1);
    if (t.type === 'sandbox') {
      fx(g, 'aoe', t.x, t.y, { r: towerRange(t) });
      for (const e of g.enemies) {
        if (!e.alive || e.flying) continue;
        if (dist(t, e) <= towerRange(t)) hurtEnemy(g, e, dmg, { aoe: true });
      }
    } else if (t.type === 'interceptor') {
      g.shots.push({ x: t.x, y: t.y, tx: tgt.x, ty: tgt.y, tid: tgt.id, dmg, kind: t.branch || 'shot', life: 0.18 });
      hurtEnemy(g, tgt, dmg);
      if (t.branch === 'suppress') tgt.slow = Math.max(tgt.slow, tgt.flying ? 1.8 : 1.2);
      if (t.branch === 'pierce') {
        let second = null; let bd = 1e9;
        for (const e of g.enemies) {
          if (e.id === tgt.id || !validTarget(t, e)) continue;
          const d = dist(t, e);
          if (d < bd) { bd = d; second = e; }
        }
        if (second) hurtEnemy(g, second, dmg * 0.7);
      }
    } else {
      hurtEnemy(g, tgt, dmg);
      if (t.lv >= 2 && t.type === 'firewall') tgt.slow = Math.max(tgt.slow, 0.6);
      fx(g, 'melee', t.x, t.y, { tx: tgt.x, ty: tgt.y });
    }
  }
}

function tickEnemies(g, dt) {
  const st = passState(g);
  for (const e of g.enemies) {
    if (!e.alive) continue;
    e.slow = Math.max(0, e.slow - dt);
    e.trap = Math.max(0, e.trap - dt);
    e.atkCd = Math.max(0, e.atkCd - dt);
    e.smashCd = Math.max(0, e.smashCd - dt);
    const spec = ENEMIES[e.type];
    const cell = cellAt(g.map, e.cx, e.cy);
    const old = cell && (cell.old || g.downgraded.has(keyOf(e.cx, e.cy)));
    if (old && e.type === 'trojan') reveal(e);

    if (e.flying) {
      const spd = spec.speed * (e.slow ? 0.55 : 1);
      const len = Math.hypot(e.flyTo.x - e.flyFrom.x, e.flyTo.y - e.flyFrom.y) || 1;
      e.flyU += (spd * dt) / len;
      e.x = e.flyFrom.x + (e.flyTo.x - e.flyFrom.x) * Math.min(1, e.flyU);
      e.y = e.flyFrom.y + (e.flyTo.y - e.flyFrom.y) * Math.min(1, e.flyU);
      e.cx = Math.round(e.x); e.cy = Math.round(e.y);
      if (e.flyU >= 1) leak(g, e);
      continue;
    }

    // taunt move toward honeypot
    let goal = null;
    if (e.taunt) {
      const h = g.towers.find((t) => t.id === e.taunt && t.alive);
      if (h && dist(e, h) > 0.5 && dist(e, h) < 4.5) goal = h;
      else e.taunt = null;
    }

    // flood smash isolated nodes
    if (e.type === 'flood' || e.type === 'wan') {
      let best = null; let bd = 3.2;
      for (const k of g.isolated) {
        const [x, y] = k.split(',').map(Number);
        const d = Math.hypot(e.x - x, e.y - y);
        if (d < bd) { bd = d; best = { x, y }; }
      }
      if (best && bd > 0.55) goal = best;
      if (best && bd <= 0.7 && e.smashCd <= 0) {
        e.smashCd = 1.1;
        const tw = g.towers.find((t) => t.alive && t.x === best.x && t.y === best.y);
        const iso = g.isolators.find((t) => t.alive && t.x === best.x && t.y === best.y);
        if (tw) hurtTower(g, tw, spec.smash || 46, e);
        if (iso) {
          iso.hp -= spec.smash || 46;
          if (iso.hp <= 0) { iso.alive = false; recomputeRoutes(g, true); pushLog(g, '应急隔离器被冲毁 · 旁路直通'); }
        }
        fx(g, 'smash', best.x, best.y);
      }
    }

    if (e.blockedBy) {
      const tw = g.towers.find((t) => t.id === e.blockedBy && t.alive);
      if (!tw) e.blockedBy = null;
      else if (e.atkCd <= 0 && (e.type === 'worm' || e.type === 'flood' || e.type === 'wan')) {
        e.atkCd = 0.7;
        hurtTower(g, tw, spec.melee || 12, e);
        if (tw.type === 'honeypot' && tw.branch === 'mirror') hurtEnemy(g, e, 8);
      }
    }

    if (e.type === 'ransom' && e.atkCd <= 0) {
      let tgt = null; let bd = spec.range;
      for (const t of g.towers) {
        if (!t.alive) continue;
        const d = dist(e, t);
        const prefer = t.type === 'honeypot' ? d - 1.2 : d;
        if (prefer < bd) { bd = prefer; tgt = t; }
      }
      if (tgt) {
        e.atkCd = 1.15;
        hurtTower(g, tgt, spec.dmg, e);
        if (tgt.type !== 'honeypot') tgt.encrypt = Math.max(tgt.encrypt, spec.encrypt);
        fx(g, 'ransom', e.x, e.y, { tx: tgt.x, ty: tgt.y });
      }
    }

    if (e.type === 'packer') {
      for (const o of g.enemies) {
        if (o.alive && o.id !== e.id && dist(o, e) <= spec.aura) o.shield = Math.max(o.shield, spec.shield * 0.35);
      }
    }

    tickBoss(g, e, dt);

    if (e.trap > 0 || e.blockedBy) continue;

    let spd = spec.speed * (old ? 0.52 : 1) * (e.slow ? 0.55 : 1);
    if (goal) {
      const dx = goal.x - e.x; const dy = goal.y - e.y;
      const L = Math.hypot(dx, dy) || 1;
      const nx = e.x + (dx / L) * spd * dt;
      const ny = e.y + (dy / L) * spd * dt;
      const cx = Math.round(nx); const cy = Math.round(ny);
      if (isWalkable(g.map, cx, cy, st) || (Math.round(goal.x) === cx && Math.round(goal.y) === cy && g.isolated.has(keyOf(cx, cy)) === false)) {
        e.x = nx; e.y = ny;
      } else {
        // step toward adjacent walkable closer to goal
        e.x += (dx / L) * spd * dt * 0.35;
        e.y += (dy / L) * spd * dt * 0.35;
      }
    } else if (e.path.length) {
      const dest = e.path[Math.min(e.pi + 1, e.path.length - 1)];
      const dx = dest.x - e.x; const dy = dest.y - e.y;
      const L = Math.hypot(dx, dy);
      if (L < 0.08) {
        e.pi++;
        e.cx = dest.x; e.cy = dest.y;
        if (cellAt(g.map, e.cx, e.cy)?.node && !e.cloned && e.type === 'worm') {
          e.cloned = true;
          spawnEnemy(g, 'worm', e.gate, { cloned: true, silent: true });
          const copy = g.enemies[g.enemies.length - 1];
          copy.x = e.x; copy.y = e.y; copy.cx = e.cx; copy.cy = e.cy;
          copy.path = e.path.slice(); copy.pi = e.pi;
          pushLog(g, '蠕虫在直通节点复制');
        }
        if (e.pi >= e.path.length - 1) { leak(g, e); continue; }
      } else {
        e.x += (dx / L) * spd * dt;
        e.y += (dy / L) * spd * dt;
      }
    }
    e.cx = Math.round(e.x);
    e.cy = Math.round(e.y);
  }
}

function tickBoss(g, e, dt) {
  if (!ENEMIES[e.type]?.boss) return;
  e.bossCd -= dt;
  const hpR = e.hp / e.maxHp;
  if (e.type === 'wan') {
    if (e.bossCd <= 0) {
      e.bossCd = 7;
      g.warnCells = [...g.isolated].map((k) => { const [x, y] = k.split(',').map(Number); return { x, y }; });
      pushLog(g, '万傀预警 · 洪峰即将冲击隔离节点');
      e.pending = 'surge';
    }
    if (e.pending === 'surge' && e.bossCd < 5.4) {
      e.pending = null;
      for (const k of [...g.isolated]) {
        const [x, y] = k.split(',').map(Number);
        const tw = g.towers.find((t) => t.alive && t.x === x && t.y === y);
        const iso = g.isolators.find((t) => t.alive && t.x === x && t.y === y);
        if (tw) hurtTower(g, tw, 90, e);
        if (iso) { iso.alive = false; }
      }
      recomputeRoutes(g, true);
      fx(g, 'surge', e.x, e.y);
      g.warnCells = [];
    }
    if (hpR < 0.55 && !e.spawnedAdds) {
      e.spawnedAdds = true;
      for (let i = 0; i < 8; i++) spawnEnemy(g, 'worm', e.gate, { cloned: true, silent: true });
      pushLog(g, '万傀释放蠕虫群');
    }
  }
  if (e.type === 'mirage') {
    if (e.bossCd <= 0) {
      e.bossCd = 8;
      const ahead = e.path[Math.min(e.pi + 3, e.path.length - 1)] || { x: e.cx, y: e.cy };
      const cells = [];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const c = cellAt(g.map, ahead.x + dx, ahead.y + dy);
        if (c && c.walk && !c.node) cells.push(keyOf(c.x, c.y));
      }
      if (canKeepConnected(g, null, cells)) {
        g.warnCells = cells.map((k) => { const [x, y] = k.split(',').map(Number); return { x, y }; });
        e.pendingHole = cells;
        pushLog(g, '蜃楼预警 · 伪路由黑洞即将形成');
      } else {
        pushLog(g, '蜃楼改选不会封死的黑洞位置');
      }
    }
    if (e.pendingHole && e.bossCd < 6.2) {
      for (const k of e.pendingHole) g.blocked.add(k);
      e.holeLife = 5;
      e.pendingHole = null;
      recomputeRoutes(g, true);
      g.warnCells = [];
    }
    if (e.holeLife > 0) {
      e.holeLife -= dt;
      if (e.holeLife <= 0) { g.blocked.clear(); recomputeRoutes(g, true); }
    }
    if (hpR < 0.5 && e.bossCd < 7.5 && !e.stormed) {
      e.stormed = true;
      for (const t of g.towers) if (t.alive && dist(t, e) < 5) t.shield = Math.max(0, t.shield - 50);
      fx(g, 'storm', e.x, e.y);
      pushLog(g, '蜃楼发动路由风暴 · 附近护盾被削弱');
    }
    if (hpR >= 0.5) e.stormed = false;
  }
  if (e.type === 'shade') {
    if (e.phase === 1 && hpR < 0.7) {
      e.phase = 2; e.revealed = true; e.armor = 0.35;
      for (let i = 0; i < 4; i++) spawnEnemy(g, 'trojan', e.gate, { silent: true });
      pushLog(g, '蛰影提权 · 护甲强化并放出木马');
    }
    if (e.phase === 2 && hpR < 0.38) {
      e.phase = 3;
      const lock = (g.def.opsLock || []).map((c) => keyOf(c.x, c.y));
      g.warnCells = g.def.opsLock || [];
      pushLog(g, '蛰影预警 · 即将锁死运维环');
      e.pendingLock = lock;
    }
    if (e.pendingLock && e.bossCd < 0) {
      if (canKeepConnected(g, null, e.pendingLock)) {
        for (const k of e.pendingLock) g.blocked.add(k);
        recomputeRoutes(g, true);
        pushLog(g, '蛰影锁死运维环一段 · 道路改变');
      }
      e.pendingLock = null;
      e.lockLife = 8;
      g.warnCells = [];
      e.bossCd = 9;
    }
    if (e.lockLife > 0) {
      e.lockLife -= dt;
      if (e.lockLife <= 0) {
        for (const c of g.def.opsLock || []) g.blocked.delete(keyOf(c.x, c.y));
        recomputeRoutes(g, true);
      }
    }
  }
}

function leak(g, e) {
  if (!e.alive) return;
  e.alive = false;
  g.integrity -= e.leak;
  g.stats.leaked++;
  pushLog(g, `${ENEMIES[e.type].name} 抵达出口 · 中枢完整度 -${e.leak}`);
  fx(g, 'leak', e.x, e.y);
  if (g.integrity <= 0) {
    g.integrity = 0;
    g.over = 'lose';
    pushLog(g, '中枢完整度归零 · 事件升级为重大事故');
  }
}

export function tick(g, dt) {
  if (g.paused || g.over) return;
  dt *= g.speed;
  g.time += dt;
  g.compute += 4.2 * dt;
  for (const [k, v] of [...g.reisoCd]) {
    const n = v - dt;
    if (n <= 0) g.reisoCd.delete(k); else g.reisoCd.set(k, n);
  }
  for (const [k, v] of [...g.downgraded]) {
    const n = v - dt;
    if (n <= 0) g.downgraded.delete(k); else g.downgraded.set(k, n);
  }
  if ([...g.downgraded.keys()].length === 0 && g._downPrev) recomputeRoutes(g, true);
  g._downPrev = g.downgraded.size > 0;

  for (const k of Object.keys(g.itemCd)) g.itemCd[k] = Math.max(0, g.itemCd[k] - dt);

  if (!g.waveActive && !g.demo) {
    // auto wait; player starts via UI, but auto-start after 8s for flow
    g._idle = (g._idle || 0) + dt;
    if (g.wave === 0 && g._idle > 10) startWave(g);
    else if (g.wave > 0 && g._idle > 7) startWave(g);
  }

  if (g.waveActive) {
    while (g.spawnQueue.length && g.spawnQueue[0].t <= g.time) {
      const s = g.spawnQueue.shift();
      spawnEnemy(g, s.type, s.gate);
    }
  }

  tickTowers(g, dt);
  tickEnemies(g, dt);

  for (const iso of g.isolators) {
    if (!iso.alive) continue;
    iso.life -= dt;
    if (iso.life <= 0) { iso.alive = false; recomputeRoutes(g, true); pushLog(g, '应急隔离器到期 · 旁路直通'); }
  }

  // intel from holding isolation
  g._hold = (g._hold || 0) + dt;
  if (g._hold >= 3) {
    g._hold = 0;
    let n = 0;
    for (const t of g.towers) if (t.alive && t.onNode && (t.type === 'firewall' || t.type === 'airgap')) n++;
    if (n) g.intel += n;
  }

  for (const s of g.shots) s.life -= dt;
  g.shots = g.shots.filter((s) => s.life > 0);
  for (const f of g.fx) f.t += dt;
  g.fx = g.fx.filter((f) => f.t < f.life);

  g.enemies = g.enemies.filter((e) => e.alive || e._keep);
  g.towers = g.towers.filter((t) => t.alive || t._fade);

  if (g.waveActive && g.spawnQueue.length === 0 && g.enemies.length === 0) {
    g.waveActive = false;
    g._idle = 0;
    pushLog(g, `波次 ${g.wave} 肃清`);
    if (g.wave >= WAVES[g.mapId].length) {
      g.over = 'win';
      pushLog(g, '全部波次结束 · 中枢仍在线');
    }
  }
}

export function forecast(g) {
  const waves = WAVES[g.mapId];
  const idx = g.waveActive ? g.wave - 1 : g.wave;
  const plan = waves[Math.min(idx, waves.length - 1)] || [];
  const by = {};
  for (const p of plan) {
    by[p.gate] = by[p.gate] || [];
    by[p.gate].push(`${ENEMIES[p.type].name}×${p.n}`);
  }
  return by;
}

export function snapshot(g) {
  return JSON.stringify({
    time: g.time, wave: g.wave, compute: g.compute, intel: g.intel, integrity: g.integrity,
  });
}

export { spawnEnemy, CELL_SIZE };
