/* ============================================================
   55-entities.js — 敌人 AI、命中判定、拾取物与出口交互
   · 骷髅守卫 / 骷髅队长：待机 → 追击（视线内直追，否则沿 BFS 流场绕墙）
     → 近战挥砍（前摇 0.16s 命中判定）→ 受击白闪 → 死亡倒成白骨
   · fireHitscan()：沿玩家朝向做 2D 射线命中判定（先被墙挡住则打空）
   · 拾取物：靠近 0.55 格自动拾取（血包 +25、弹药箱 +8，满则不收）
   · 出口：全灭敌人后解封；靠近开启的传送门 → 通关
   ============================================================ */

const ENTITY_CFG = {
  pickupRadius: 0.58,
  activateDist: 11.5,
  activateNear: 6.0,
  flowRecompute: 0.3,
  hitHalfWidth: 0.36,
  hitHalfWidthSlope: 0.02,
  meleeHitTime: 0.16,
  attackAnimTime: 0.44,
  hurtFlashTime: 0.22,
  corpseFadeStart: 4.2,
  corpseFadeEnd: 5.6,
  exitWinDist: 1.22,
  gateHintDist: 1.42,
  gateHintCooldown: 3.2,
};

const DIRS8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

const world = {
  enemies: [],
  pickups: [],
  flow: new Int16Array(MAP.width * MAP.height),
  flowCellX: -1,
  flowCellY: -1,
  flowTimer: 0,
};

function resetRunEntities() {
  world.enemies = MAP.enemySpawns.map(function (s, i) {
    const cfg = ENEMY_KINDS[s.kind];
    return {
      id: 'enemy-' + i, kind: s.kind, cfg,
      x: s.c + 0.5, y: s.r + 0.5, homeX: s.c + 0.5, homeY: s.r + 0.5,
      hp: cfg.hp, maxHp: cfg.hp,
      state: 'idle',               // idle | chase | attack | dead
      animT: (i * 0.37) % 1,
      attackT: 0, attackHit: false, cooldown: 0,
      hurtT: 0, deadT: 0,
      face: 0, aggro: false, stuckT: 0,
    };
  });
  world.pickups = MAP.pickupSpawns.map(function (s, i) {
    const cfg = PICKUP_KINDS[s.kind];
    return { id: 'pickup-' + i, kind: s.kind, cfg, x: s.c + 0.5, y: s.r + 0.5, taken: false, bobT: (i * 0.53) % TAU };
  });
  world.flow.fill(-1);
  world.flowCellX = -1;
  world.flowCellY = -1;
  world.flowTimer = 0;
}

/* BFS 距离场下坡：在 8 邻域里选距离更小且可通行的格（对角需两侧正交格都可走） */
function flowNextCell(map, flow, x, y) {
  const cx = Math.floor(x), cy = Math.floor(y);
  const w = map.width;
  const cur = flow[cy * w + cx];
  if (cur < 0) return null;
  let bestVal = cur, bx = -1, by = -1;
  for (let k = 0; k < DIRS8.length; k++) {
    const dx = DIRS8[k][0], dy = DIRS8[k][1];
    const nx = cx + dx, ny = cy + dy;
    if (nx < 0 || ny < 0 || nx >= map.width || ny >= map.height) continue;
    if (isSolidCell(map, nx, ny)) continue;
    if (dx !== 0 && dy !== 0 && (isSolidCell(map, cx + dx, cy) || isSolidCell(map, cx, cy + dy))) continue;
    const v = flow[ny * w + nx];
    if (v >= 0 && v < bestVal) { bestVal = v; bx = nx; by = ny; }
  }
  if (bx < 0) return null;
  return { x: bx + 0.5, y: by + 0.5 };
}

/* ---------- 玩家射击：2D 射线命中判定 ---------- */
function fireHitscan() {
  const p = state.player;
  const dx = Math.cos(p.angle), dy = Math.sin(p.angle);
  const wall = castRay(MAP, p.x, p.y, dx, dy);
  const maxDist = Math.min(wall.dist, 18);
  let best = null, bestAlong = maxDist + 1;
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.state === 'dead') continue;
    const ex = e.x - p.x, ey = e.y - p.y;
    const along = ex * dx + ey * dy;
    if (along <= 0.08 || along >= bestAlong || along > maxDist) continue;
    const perp = Math.abs(ex * dy - ey * dx);
    const halfW = ENTITY_CFG.hitHalfWidth + along * ENTITY_CFG.hitHalfWidthSlope;
    if (perp > halfW) continue;
    best = e;
    bestAlong = along;
  }
  if (!best) return { hit: false, killed: false, enemy: null, wallDist: wall.dist };
  best.hp -= 1;
  best.hurtT = ENTITY_CFG.hurtFlashTime;
  best.aggro = true;
  if (best.state === 'idle') best.state = 'chase';
  if (best.hp <= 0) {
    killEnemy(best);
    return { hit: true, killed: true, enemy: best, wallDist: wall.dist, along: bestAlong };
  }
  return { hit: true, killed: false, enemy: best, wallDist: wall.dist, along: bestAlong };
}

function killEnemy(e) {
  e.state = 'dead';
  e.hp = 0;
  e.deadT = 0;
  const p = state.player;
  p.kills++;
  p.score += e.cfg.score;
  audio.play('enemyDeath');
  showToast('击杀 ' + e.cfg.name + '  +' + e.cfg.score, 'good');
  if (p.kills >= MAP.totalEnemies && !state.exitUnlocked) {
    state.exitUnlocked = true;
    audio.play('unlock');
    showToast('出口封印已解除！前往翠绿传送门', 'good');
  }
  updateHud();
}

/* ---------- 玩家受伤 ---------- */
function damagePlayer(amount, enemy) {
  if (state.mode !== 'playing') return;
  const p = state.player;
  p.health = Math.max(0, p.health - amount);
  state.hurtT = 0.5;
  state.shakeT = 0.16;
  audio.play('hurt');
  flashDamage(Math.min(0.85, 0.32 + amount / 40));
  if (p.health <= 0) {
    triggerDeath();
  }
  updateHud();
}

/* ---------- 敌人更新 ---------- */
function updateEnemies(dt) {
  const p = state.player;
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.hurtT > 0) e.hurtT = Math.max(0, e.hurtT - dt);
    if (e.cooldown > 0) e.cooldown = Math.max(0, e.cooldown - dt);
    if (e.state === 'dead') { e.deadT += dt; continue; }

    const dx = p.x - e.x, dy = p.y - e.y;
    const dist = Math.hypot(dx, dy);

    if (e.state === 'idle') {
      const los0 = hasLineOfSight(MAP, e.x, e.y, p.x, p.y);
      if (e.aggro || (dist < ENTITY_CFG.activateNear) || (dist < ENTITY_CFG.activateDist && los0)) {
        e.state = 'chase';
        e.aggro = true;
      } else {
        e.animT += dt * 0.25;
        continue;
      }
    }

    if (e.state === 'attack') {
      e.attackT += dt;
      e.face = Math.atan2(dy, dx);
      if (!e.attackHit && e.attackT >= ENTITY_CFG.meleeHitTime) {
        e.attackHit = true;
        if (dist <= e.cfg.attackRange + 0.38) damagePlayer(e.cfg.damage, e);
        if (state.mode !== 'playing') return;
      }
      if (e.attackT >= ENTITY_CFG.attackAnimTime) {
        e.state = 'chase';
        e.cooldown = e.cfg.attackCooldown;
        e.attackT = 0;
      }
      continue;
    }

    /* chase */
    if (dist <= e.cfg.attackRange && e.cooldown <= 0) {
      e.state = 'attack';
      e.attackT = 0;
      e.attackHit = false;
      e.face = Math.atan2(dy, dx);
      audio.play('enemyAttack');
      continue;
    }
    e.face = Math.atan2(dy, dx);

    const los = hasLineOfSight(MAP, e.x, e.y, p.x, p.y);
    let tx = p.x, ty = p.y;
    if (!los && dist >= 1.6) {
      const next = flowNextCell(MAP, world.flow, e.x, e.y);
      if (next) { tx = next.x; ty = next.y; }
    }
    let ddx = tx - e.x, ddy = ty - e.y;
    const dl = Math.hypot(ddx, ddy);
    let mvx = 0, mvy = 0;
    if (dl > 1e-4) {
      const sp = e.cfg.speed * (los ? 1 : 0.92);
      mvx = ddx / dl * sp;
      mvy = ddy / dl * sp;
    }
    /* 与玩家保持不重叠 */
    if (dist < 0.62) { mvx = 0; mvy = 0; }
    /* 与其他敌人轻量分离，避免叠成一团 */
    for (let j = 0; j < world.enemies.length; j++) {
      if (j === i) continue;
      const o = world.enemies[j];
      if (o.state === 'dead') continue;
      const ox = e.x - o.x, oy = e.y - o.y;
      const od = Math.hypot(ox, oy);
      if (od < 0.5 && od > 1e-4) { mvx += (ox / od) * 0.55; mvy += (oy / od) * 0.55; }
    }
    const res = moveWithCollision(MAP, e, mvx * dt, mvy * dt, e.cfg.radius);
    if (res.moved > 1e-4) {
      e.animT += dt * (e.kind === 'x' ? 1.15 : 1.45);
      e.stuckT = 0;
    } else {
      e.stuckT += dt;
      /* 被别的敌人或墙角卡住时稍微侧移一步 */
      if (e.stuckT > 0.45 && dist > 1.3) {
        const side = (i % 2 === 0) ? 1 : -1;
        const sx = Math.cos(e.face + side * Math.PI / 2) * e.cfg.speed * 0.6;
        const sy = Math.sin(e.face + side * Math.PI / 2) * e.cfg.speed * 0.6;
        moveWithCollision(MAP, e, sx * dt, sy * dt, e.cfg.radius);
        e.stuckT = 0.2;
      }
    }
    e.x = clamp(e.x, 0.3, MAP.width - 0.3);
    e.y = clamp(e.y, 0.3, MAP.height - 0.3);
  }
}

/* ---------- 拾取物更新 ---------- */
function updatePickups(dt) {
  const p = state.player;
  for (let i = 0; i < world.pickups.length; i++) {
    const pk = world.pickups[i];
    pk.bobT += dt;
    if (pk.taken) continue;
    const d = Math.hypot(p.x - pk.x, p.y - pk.y);
    if (d > ENTITY_CFG.pickupRadius) continue;
    if (pk.kind === 'h') {
      if (p.health >= p.maxHealth) continue;
      const heal = Math.min(pk.cfg.heal, p.maxHealth - p.health);
      p.health += heal;
      pk.taken = true;
      audio.play('pickupHealth');
      showToast('+' + heal + ' 生命', 'good');
      updateHud();
    } else if (pk.kind === 'a') {
      if (p.ammo >= p.maxAmmo) continue;
      const gain = Math.min(pk.cfg.ammo, p.maxAmmo - p.ammo);
      p.ammo += gain;
      pk.taken = true;
      audio.play('pickupAmmo');
      showToast('+' + gain + ' 弹药', 'good');
      updateHud();
    }
  }
}

/* ---------- 出口 / 胜利 ---------- */
function updateExit(dt) {
  const p = state.player;
  if (state.gateHintT > 0) state.gateHintT = Math.max(0, state.gateHintT - dt);
  const ex = MAP.exit;
  const de = Math.hypot(p.x - ex.x, p.y - ex.y);
  if (state.exitUnlocked) {
    if (de < ENTITY_CFG.exitWinDist) triggerVictory();
  } else if (de < ENTITY_CFG.gateHintDist && state.gateHintT <= 0) {
    state.gateHintT = ENTITY_CFG.gateHintCooldown;
    audio.play('gateHint');
    showToast('闸门被封印：先消灭所有骷髅守卫（剩余 ' + (MAP.totalEnemies - p.kills) + '）', 'warn');
  }
}

/* 每帧实体总更新（由 60-game.js 的 update(dt) 调用） */
function updateEntities(dt) {
  if (state.mode !== 'playing') return;
  const p = state.player;
  const pcx = Math.floor(p.x), pcy = Math.floor(p.y);
  world.flowTimer -= dt;
  if (pcx !== world.flowCellX || pcy !== world.flowCellY || world.flowTimer <= 0) {
    computeFlowField(MAP, p.x, p.y, world.flow);
    world.flowCellX = pcx;
    world.flowCellY = pcy;
    world.flowTimer = ENTITY_CFG.flowRecompute;
  }
  updateEnemies(dt);
  if (state.mode !== 'playing') return;
  updatePickups(dt);
  if (state.mode !== 'playing') return;
  updateExit(dt);
}

/* ---------- 精灵清单（交给 50-render.js 的 spritePass 做 Z-Buffer 遮挡） ---------- */
function collectSprites() {
  const out = [];
  const t = state.time;
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.state === 'dead') {
      let alpha = 1;
      if (e.deadT > ENTITY_CFG.corpseFadeStart) {
        alpha = Math.max(0, 1 - (e.deadT - ENTITY_CFG.corpseFadeStart) / (ENTITY_CFG.corpseFadeEnd - ENTITY_CFG.corpseFadeStart));
      }
      if (alpha <= 0.01) continue;
      out.push({
        id: e.id, kind: 'enemy', sub: e.kind, state: 'dead',
        x: e.x, y: e.y,
        sprite: e.kind === 'x' ? sprites.eliteDead : sprites.guardDead,
        scale: e.kind === 'x' ? 1.12 : 1.0, vOffset: 0, alpha: alpha,
      });
      continue;
    }
    const set = e.kind === 'x' ? sprites.elite : sprites.guard;
    let frame;
    if (e.state === 'attack') frame = set.attack;
    else if (e.state === 'chase') frame = (Math.floor(e.animT * 2) % 2 === 1) ? set.walk1 : set.walk0;
    else frame = set.walk0;
    const tint = e.hurtT > 0 ? Math.min(1, e.hurtT / ENTITY_CFG.hurtFlashTime) * 0.75 : 0;
    out.push({
      id: e.id, kind: 'enemy', sub: e.kind, state: e.state,
      x: e.x, y: e.y, sprite: frame,
      scale: e.kind === 'x' ? 1.18 : 1.0, vOffset: 0, tint: tint, hp: e.hp,
    });
  }
  for (let i = 0; i < world.pickups.length; i++) {
    const pk = world.pickups[i];
    if (pk.taken) continue;
    const hover = 0.05 + 0.035 * Math.sin(t * 3.2 + pk.bobT);
    out.push({
      id: pk.id, kind: 'pickup', sub: pk.kind, state: 'idle',
      x: pk.x, y: pk.y,
      sprite: pk.kind === 'h' ? sprites.medkit : sprites.ammo,
      scale: 0.5, vOffset: hover,
    });
  }
  return out;
}

/* 调试用：实体状态快照 */
function entitiesSnapshot() {
  return {
    enemies: world.enemies.map(function (e) {
      return { id: e.id, kind: e.kind, x: +e.x.toFixed(3), y: +e.y.toFixed(3), hp: e.hp, state: e.state,
               cooldown: +e.cooldown.toFixed(3), hurtT: +e.hurtT.toFixed(3), deadT: +e.deadT.toFixed(3), aggro: e.aggro };
    }),
    pickups: world.pickups.map(function (pk) {
      return { id: pk.id, kind: pk.kind, x: pk.x, y: pk.y, taken: pk.taken };
    }),
    flowCell: [world.flowCellX, world.flowCellY],
  };
}