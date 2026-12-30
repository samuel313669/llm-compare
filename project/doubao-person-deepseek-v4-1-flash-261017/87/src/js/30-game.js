'use strict';

/* ============================================================
 * TerraGlow · 30 玩家物理、挖掘建造、掉落物、背包与合成
 * ============================================================ */

let gameTime = 0;
let worldTime = 0;
let tod = START_TOD;
let dayCount = 1;
let pausedByOverlay = null;
let gameStarted = false;

let player = null;
let camera = { x: 0, y: 0, shake: 0 };
let lightTimer = 0;
let lightDirty = true;

let hotbar = new Array(HOTBAR_SIZE).fill(null);
let backpack = new Array(BACKPACK_SIZE).fill(null);
let selectedSlot = 0;

let drops = [];
let particles = [];
let damageTexts = [];
let swordSwing = null;
let mining = { active: false, tx: -1, ty: -1, progress: 0, sndTimer: 0 };
let pickupBuffer = {};
let pickupBufferTimer = 0;
let lastHints = {};

const keys = {};
const mouse = { x: VIEW_W / 2, y: VIEW_H / 2, inside: false, leftDown: false, rightDown: false };

let stats = null;

function resetStats() {
  stats = {
    woodCollected: 0,
    workbenchPlaced: 0,
    pickCrafted: false,
    furnacePlaced: 0,
    ingotSmelted: 0,
    torchesUnderground: 0,
    crystalMined: 0,
    mobsKilled: 0,
    deepest: 0,
    crafts: 0,
    torchesPlaced: 0,
    damageDealt: 0,
    damageTaken: 0,
  };
}

function resetSessionState() {
  gameTime = 0;
  worldTime = 0;
  tod = START_TOD;
  dayCount = 1;
  pausedByOverlay = null;
  hotbar = new Array(HOTBAR_SIZE).fill(null);
  backpack = new Array(BACKPACK_SIZE).fill(null);
  selectedSlot = 0;
  drops = [];
  particles = [];
  damageTexts = [];
  swordSwing = null;
  mining = { active: false, tx: -1, ty: -1, progress: 0, sndTimer: 0 };
  pickupBuffer = {};
  pickupBufferTimer = 0;
  lastHints = {};
  resetStats();
  mobs = [];
  mobSeq = 1;
  mobSpawnTimer = 2.1;

  player = {
    x: world.spawn.x,
    y: world.spawn.y,
    w: PLAYER_W,
    h: PLAYER_H,
    vx: 0,
    vy: 0,
    dir: 1,
    onGround: true,
    coyote: 0.1,
    jumpBuffer: 0,
    hp: MAX_HP,
    maxHp: MAX_HP,
    invuln: 0,
    attackCooldown: 0,
    placeCooldown: 0,
    useAnim: 0,
    walkPhase: 0,
    hurtFlash: 0,
    dead: false,
    deathTimer: 0,
    blockedX: false,
    blockedY: false,
    fallSpeed: 0,
    lastGroundAt: 0,
    stepFlash: 0,
  };
  camera.x = clamp(player.x + player.w / 2 - VIEW_W / 2, 0, WORLD_W * TILE - VIEW_W);
  camera.y = clamp(player.y + player.h / 2 - VIEW_H * CAM_ANCHOR_Y, 0, WORLD_H * TILE - VIEW_H);
  camera.shake = 0;

  for (const k of Object.keys(keys)) delete keys[k];
  mouse.leftDown = false;
  mouse.rightDown = false;

  addItem('torch', 8, true);
}

/* ------------------------- 背包与物品 ------------------------- */

function itemDef(id) {
  return ITEMS[id] || null;
}

function countItem(id) {
  let total = 0;
  for (let i = 0; i < HOTBAR_SIZE; i++) if (hotbar[i] && hotbar[i].id === id) total += hotbar[i].count;
  for (let i = 0; i < BACKPACK_SIZE; i++) if (backpack[i] && backpack[i].id === id) total += backpack[i].count;
  return total;
}

function canAddItem(id, count) {
  const maxStack = ITEMS[id].stack || 99;
  let rem = count;
  for (let i = 0; i < HOTBAR_SIZE && rem > 0; i++) {
    const s = hotbar[i];
    if (s && s.id === id && maxStack > 1 && s.count < maxStack) rem -= Math.min(rem, maxStack - s.count);
  }
  for (let i = 0; i < BACKPACK_SIZE && rem > 0; i++) {
    const s = backpack[i];
    if (s && s.id === id && maxStack > 1 && s.count < maxStack) rem -= Math.min(rem, maxStack - s.count);
  }
  for (let i = 0; i < HOTBAR_SIZE && rem > 0; i++) {
    if (!hotbar[i]) rem -= Math.min(rem, maxStack);
  }
  for (let i = 0; i < BACKPACK_SIZE && rem > 0; i++) {
    if (!backpack[i]) rem -= Math.min(rem, maxStack);
  }
  return rem <= 0;
}

function addItem(id, count, silent) {
  if (!id || count <= 0) return 0;
  const maxStack = ITEMS[id].stack || 99;
  let rem = count;
  const lists = [hotbar, backpack];
  // 先叠加到已有堆叠
  for (const arr of lists) {
    for (let i = 0; i < arr.length && rem > 0; i++) {
      const s = arr[i];
      if (s && s.id === id && maxStack > 1 && s.count < maxStack) {
        const add = Math.min(rem, maxStack - s.count);
        s.count += add;
        rem -= add;
      }
    }
  }
  // 再放入空槽：优先快捷栏
  for (const arr of lists) {
    for (let i = 0; i < arr.length && rem > 0; i++) {
      if (!arr[i]) {
        const add = Math.min(rem, maxStack);
        arr[i] = { id, count: add };
        rem -= add;
      }
    }
  }
  if (!silent) markInventoryChanged();
  return rem;
}

function consumeItem(id, count) {
  let rem = count;
  const lists = [hotbar, backpack];
  for (const arr of lists) {
    for (let i = arr.length - 1; i >= 0 && rem > 0; i--) {
      const s = arr[i];
      if (s && s.id === id) {
        const take = Math.min(rem, s.count);
        s.count -= take;
        rem -= take;
        if (s.count <= 0) arr[i] = null;
      }
    }
  }
  return rem === 0;
}

function consumeSelected(n) {
  const s = hotbar[selectedSlot];
  if (!s) return;
  s.count -= n;
  if (s.count <= 0) hotbar[selectedSlot] = null;
}

function selectedStack() {
  return hotbar[selectedSlot] || null;
}

function selectedDef() {
  const s = selectedStack();
  return s ? ITEMS[s.id] : null;
}

function playerHoldsTorch() {
  const s = selectedStack();
  return !!(s && s.id === 'torch' && s.count > 0);
}

function toolInfo() {
  const def = selectedDef();
  if (def && def.tool === 'pick') return { tier: def.tier, speed: def.speed, name: def.name };
  return { tier: 0, speed: 0.62, name: '徒手' };
}

function markInventoryChanged() {
  if (typeof refreshHotbarUI === 'function') refreshHotbarUI();
  if (pausedByOverlay === 'inventory' && typeof refreshInventoryUI === 'function') refreshInventoryUI();
}

function queuePickupToast(id, count) {
  pickupBuffer[id] = (pickupBuffer[id] || 0) + count;
  pickupBufferTimer = 0.22;
  if (id === 'wood') stats.woodCollected += count;
  if (id === 'crystal') stats.crystalMined += count;
  if (typeof refreshObjectivesUI === 'function') refreshObjectivesUI();
}

function flushPickupToast() {
  const ids = Object.keys(pickupBuffer);
  if (!ids.length) return;
  const parts = ids.map((id) => `${ITEMS[id].name} ×${pickupBuffer[id]}`);
  pickupBuffer = {};
  if (typeof showToast === 'function') showToast('拾取：' + parts.join(' · '), 'item');
}

/* ------------------------- 站位与设施检测 ------------------------- */

function playerCenter() {
  return { x: player.x + player.w / 2, y: player.y + player.h / 2 };
}

function getNearbyStations() {
  const pcx = Math.floor((player.x + player.w / 2) / TILE);
  const pcy = Math.floor((player.y + player.h / 2) / TILE);
  let workbench = false;
  let furnace = false;
  for (let dy = -5; dy <= 5; dy++) {
    for (let dx = -5; dx <= 5; dx++) {
      if (dx * dx + dy * dy > 26) continue;
      const t = getTile(pcx + dx, pcy + dy);
      if (t === T.WORKBENCH) workbench = true;
      else if (t === T.FURNACE) furnace = true;
    }
  }
  return { workbench, furnace };
}

function canCraft(recipe) {
  if (recipe.station) {
    const st = getNearbyStations();
    if (!st[recipe.station]) return { ok: false, reason: 'station' };
  }
  for (const id of Object.keys(recipe.needs)) {
    if (countItem(id) < recipe.needs[id]) return { ok: false, reason: 'mats' };
  }
  if (!canAddItem(recipe.out, recipe.count)) return { ok: false, reason: 'full' };
  return { ok: true, reason: null };
}

function craftRecipe(recipeId) {
  const recipe = RECIPES.find((r) => r.id === recipeId);
  if (!recipe) return false;
  const chk = canCraft(recipe);
  if (!chk.ok) {
    if (chk.reason === 'station') showToast(`需要靠近${STATION_LABEL[recipe.station]}才能合成`, 'warn');
    else if (chk.reason === 'mats') showToast('材料不足，再探索一下吧', 'warn');
    else showToast('背包已满，无法放入成品', 'warn');
    Sound.uiClick();
    return false;
  }
  for (const id of Object.keys(recipe.needs)) consumeItem(id, recipe.needs[id]);
  addItem(recipe.out, recipe.count, true);
  stats.crafts++;
  if (recipe.out === 'wood_pickaxe' || recipe.out === 'copper_pickaxe' || recipe.out === 'iron_pickaxe') stats.pickCrafted = true;
  if (recipe.out === 'copper_ingot' || recipe.out === 'iron_ingot' || recipe.out === 'gold_ingot') stats.ingotSmelted++;
  Sound.craft();
  showToast(`合成成功：${ITEMS[recipe.out].name} ×${recipe.count}`, 'good');
  markInventoryChanged();
  refreshObjectivesUI();
  return true;
}

function drinkPotion() {
  const stack = selectedStack();
  if (!stack || stack.id !== 'healing_potion') return;
  if (player.hp >= player.maxHp) {
    hint('hp-full', '生命值已满，不需要饮用治疗药水', 'info');
    return;
  }
  consumeSelected(1);
  const heal = ITEMS.healing_potion.heal;
  const before = player.hp;
  player.hp = Math.min(player.maxHp, player.hp + heal);
  const gained = Math.max(0, player.hp - before);
  Sound.drink();
  spawnHealEffect(player.x + player.w / 2, player.y + player.h / 2);
  spawnDamageText(player.x + player.w / 2, player.y + 6, '+' + gained, '#8bf0a8', true);
  showToast(`饮下治疗药水 · 恢复 ${gained / 10} 颗红心`, 'good');
  markInventoryChanged();
  refreshVitalsUI();
}

/* ------------------------- 物理与 AABB 碰撞 ------------------------- */

function collidesRectAt(x, y, w, h) {
  const x0 = Math.floor((x + 0.01) / TILE);
  const x1 = Math.floor((x + w - 0.01) / TILE);
  const y0 = Math.floor((y + 0.01) / TILE);
  const y1 = Math.floor((y + h - 0.01) / TILE);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (solidAt(tx, ty)) return true;
    }
  }
  return false;
}

function rectsOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

function moveBodyX(body, dx) {
  body.blockedX = false;
  if (!dx) return;
  body.x += dx;
  const y0 = Math.floor((body.y + 0.45) / TILE);
  const y1 = Math.floor((body.y + body.h - 0.45) / TILE);
  if (dx > 0) {
    const tx = Math.floor((body.x + body.w - 0.001) / TILE);
    for (let ty = y0; ty <= y1; ty++) {
      if (solidAt(tx, ty)) {
        body.x = tx * TILE - body.w;
        body.blockedX = true;
        break;
      }
    }
  } else {
    const tx = Math.floor(body.x / TILE);
    for (let ty = y0; ty <= y1; ty++) {
      if (solidAt(tx, ty)) {
        body.x = (tx + 1) * TILE;
        body.blockedX = true;
        break;
      }
    }
  }
  if (body.blockedX && body.vx !== undefined) body.vx = 0;
}

function moveBodyY(body, dy) {
  body.blockedY = false;
  if (dy === 0) {
    const ty = Math.floor((body.y + body.h + 0.5) / TILE);
    const x0 = Math.floor((body.x + 0.4) / TILE);
    const x1 = Math.floor((body.x + body.w - 0.4) / TILE);
    let ground = false;
    for (let tx = x0; tx <= x1; tx++) if (solidAt(tx, ty)) ground = true;
    body.onGround = ground;
    return;
  }
  body.y += dy;
  const x0 = Math.floor((body.x + 0.45) / TILE);
  const x1 = Math.floor((body.x + body.w - 0.45) / TILE);
  if (dy > 0) {
    const ty = Math.floor((body.y + body.h - 0.001) / TILE);
    for (let tx = x0; tx <= x1; tx++) {
      if (solidAt(tx, ty)) {
        body.y = ty * TILE - body.h;
        body.vy = 0;
        body.blockedY = true;
        body.onGround = true;
        return;
      }
    }
    body.onGround = false;
  } else {
    const ty = Math.floor(body.y / TILE);
    for (let tx = x0; tx <= x1; tx++) {
      if (solidAt(tx, ty)) {
        body.y = (ty + 1) * TILE;
        body.vy = 0;
        body.blockedY = true;
        break;
      }
    }
    body.onGround = false;
  }
}

/* ------------------------- 玩家更新 ------------------------- */

function inputAxis() {
  let ax = 0;
  if (keys.KeyD || keys.ArrowRight) ax += 1;
  if (keys.KeyA || keys.ArrowLeft) ax -= 1;
  return ax;
}

function updatePlayer(dt) {
  player.invuln = Math.max(0, player.invuln - dt);
  player.attackCooldown = Math.max(0, player.attackCooldown - dt);
  player.placeCooldown = Math.max(0, player.placeCooldown - dt);
  player.useAnim = Math.max(0, player.useAnim - dt * 5.5);
  player.hurtFlash = Math.max(0, player.hurtFlash - dt);
  player.stepFlash = Math.max(0, player.stepFlash - dt);

  if (swordSwing) {
    swordSwing.t += dt;
    if (swordSwing.t >= swordSwing.duration) swordSwing = null;
  }
  if (player.dead) {
    player.deathTimer += dt;
    return;
  }

  // 水平奔跑：平滑加速与减速
  const ax = inputAxis();
  if (ax !== 0) player.dir = ax;
  const maxSpeed = 214;
  const targetVx = ax * maxSpeed;
  if (ax !== 0) {
    player.vx = approach(player.vx, targetVx, (player.onGround ? 1900 : 1120) * dt);
  } else {
    player.vx = approach(player.vx, 0, (player.onGround ? 2350 : 520) * dt);
  }

  // 跳跃缓冲与土狼时间
  if (player.jumpBuffer > 0) player.jumpBuffer = Math.max(0, player.jumpBuffer - dt);
  if (player.coyote > 0) player.coyote = Math.max(0, player.coyote - dt);
  if (player.jumpBuffer > 0 && (player.onGround || player.coyote > 0)) {
    player.vy = -525;
    player.onGround = false;
    player.coyote = 0;
    player.jumpBuffer = 0;
    Sound.jump();
    spawnDust(player.x + player.w / 2, player.y + player.h, 5);
  }
  const holdingJump = keys.KeyW || keys.Space || keys.ArrowUp;
  if (!holdingJump && !player.onGround && player.vy < -235) player.vy = -235;

  // 重力与 X/Y 分轴移动
  player.vy = Math.min(player.vy + GRAVITY * dt, 770);
  player.fallSpeed = player.vy;
  const wasGround = player.onGround;
  moveBodyX(player, player.vx * dt);

  // 轻松跨上 1 格台阶：仅在地面水平受阻时尝试抬升 1 格
  if (player.blockedX && wasGround) {
    const sign = ax !== 0 ? ax : player.dir;
    const nx = player.x + sign * Math.max(2, Math.abs(player.vx * dt) + 1);
    if (!collidesRectAt(nx, player.y - TILE, player.w, player.h)) {
      player.y -= TILE;
      player.x = nx;
      player.blockedX = false;
      player.vy = 0;
      player.stepFlash = 0.16;
      spawnDust(player.x + player.w / 2 - sign * 4, player.y + player.h, 5);
    }
  }

  moveBodyY(player, player.vy * dt);
  if (player.onGround) {
    if (!wasGround && player.fallSpeed > 430) {
      Sound.land();
      spawnDust(player.x + player.w / 2, player.y + player.h, 7);
    }
    player.coyote = 0.105;
    player.lastGroundAt = gameTime;
    if (Math.abs(player.vx) > 40) {
      player.walkPhase += dt * (Math.abs(player.vx) / 20);
      if (Math.random() < dt * 5) spawnDust(player.x + player.w / 2 - player.dir * 6, player.y + player.h, 1);
    }
  } else if (wasGround && player.vy >= 0) {
    player.coyote = 0.105;
  }

  // 世界边界
  const minX = TILE;
  const maxX = (WORLD_W - 1) * TILE - player.w;
  if (player.x < minX) { player.x = minX; player.vx = 0; }
  if (player.x > maxX) { player.x = maxX; player.vx = 0; }
  if (player.y < 0) { player.y = 0; if (player.vy < 0) player.vy = 0; }

  // 深度记录与目标刷新
  const ptx = clamp(Math.floor((player.x + player.w / 2) / TILE), 0, WORLD_W - 1);
  const pty = Math.floor((player.y + player.h) / TILE);
  const depth = pty - world.origSurf[ptx];
  if (depth > stats.deepest) {
    const prevDone = objectiveDoneCount();
    stats.deepest = depth;
    if (objectiveDoneCount() !== prevDone) refreshObjectivesUI();
  }

  // 长按挥剑连击
  const def = selectedDef();
  if (mouse.inside && mouse.leftDown && !pausedByOverlay && def && def.tool === 'sword' && player.attackCooldown <= 0) {
    trySwordAttack();
  }
}

function updateCamera(dt) {
  const look = player.dir * 26 + clamp(player.vx * 0.16, -34, 34);
  const tx = clamp(player.x + player.w / 2 - VIEW_W / 2 + look, 0, WORLD_W * TILE - VIEW_W);
  const ty = clamp(player.y + player.h / 2 - VIEW_H * CAM_ANCHOR_Y + (player.onGround ? 0 : 14), 0, WORLD_H * TILE - VIEW_H);
  const kx = 1 - Math.exp(-6.2 * dt);
  const ky = 1 - Math.exp(-5.2 * dt);
  camera.x += (tx - camera.x) * kx;
  camera.y += (ty - camera.y) * ky;
  camera.shake = Math.max(0, camera.shake - dt * 26);
}

function snapCamera() {
  const tx = clamp(player.x + player.w / 2 - VIEW_W / 2 + player.dir * 26, 0, WORLD_W * TILE - VIEW_W);
  const ty = clamp(player.y + player.h / 2 - VIEW_H * CAM_ANCHOR_Y, 0, WORLD_H * TILE - VIEW_H);
  camera.x = tx;
  camera.y = ty;
}

/* ------------------------- 光标与目标方块 ------------------------- */

function mouseWorld() {
  return { x: mouse.x + camera.x, y: mouse.y + camera.y };
}

function mouseTile() {
  const w = mouseWorld();
  return { tx: Math.floor(w.x / TILE), ty: Math.floor(w.y / TILE) };
}

function tileDistanceToPlayer(tx, ty) {
  const pc = playerCenter();
  return Math.hypot((tx + 0.5) * TILE - pc.x, (ty + 0.5) * TILE - pc.y);
}

/* ------------------------- 挖掘 / 放置 / 破坏 ------------------------- */

function refreshLightingNow() {
  if (!lighting || !player) return;
  const pc = playerCenter();
  lighting.compute(gameTime, tod, pc.x, pc.y, playerHoldsTorch());
  lightDirty = false;
  lightTimer = 0.075;
}

function updateMining(dt) {
  if (player.dead || pausedByOverlay || !mouse.inside || !mouse.leftDown) {
    mining.active = false;
    mining.progress = 0;
    return;
  }
  const def = selectedDef();
  if (def && def.tool === 'sword') {
    mining.active = false;
    mining.progress = 0;
    return;
  }
  const { tx, ty } = mouseTile();
  if (tx !== mining.tx || ty !== mining.ty) {
    mining.tx = tx;
    mining.ty = ty;
    mining.progress = 0;
  }
  const tile = getTile(tx, ty);
  if (tile === T.AIR) {
    mining.active = false;
    mining.progress = 0;
    return;
  }
  const meta = TILES[tile];
  if (tileDistanceToPlayer(tx, ty) > REACH_TILES * TILE + 10) {
    hint('mine-reach', '距离太远：靠近方块后再挖掘', 'warn');
    mining.active = false;
    mining.progress = 0;
    return;
  }
  if (meta.unbreakable) {
    hint('bedrock', '深岩基岩坚不可摧，无法挖掘', 'warn');
    mining.active = false;
    mining.progress = 0;
    return;
  }
  const tool = toolInfo();
  if (tool.tier < meta.tier) {
    hint('tier-' + meta.tier, `需要${TIER_LABEL[meta.tier]}才能开采${meta.name}`, 'warn');
    mining.active = false;
    mining.progress = 0;
    return;
  }

  mining.active = true;
  const pc = playerCenter();
  if (inputAxis() === 0) player.dir = (tx + 0.5) * TILE >= pc.x ? 1 : -1;
  player.useAnim = 1;
  mining.progress += (dt * tool.speed) / Math.max(0.06, meta.hardness);
  mining.sndTimer -= dt;
  if (mining.sndTimer <= 0) {
    mining.sndTimer = 0.115;
    Sound.mine(tile);
    spawnChips((tx + 0.5) * TILE, (ty + 0.5) * TILE, meta.chips, 2, 70, 0.36);
  }
  if (mining.progress >= 1) {
    const bx = tx;
    const by = ty;
    mining.progress = 0;
    mining.active = false;
    mining.tx = -1;
    mining.ty = -1;
    breakTileAt(bx, by);
  }
}

function breakTileAt(tx, ty) {
  const tile = getTile(tx, ty);
  const meta = TILES[tile];
  if (tile === T.AIR || meta.unbreakable) return;

  if (tile === T.WOOD) {
    let y0 = ty;
    let y1 = ty;
    while (y0 - 1 > 0 && getTile(tx, y0 - 1) === T.WOOD) y0--;
    while (y1 + 1 < WORLD_H && getTile(tx, y1 + 1) === T.WOOD) y1++;
    const trunkCount = y1 - y0 + 1;
    const centerX = (tx + 0.5) * TILE;
    let leafCount = 0;
    for (let yy = y0; yy <= y1; yy++) {
      setTileRaw(tx, yy, T.AIR);
      updateMapTile(tx, yy);
    }
    for (let yy = y0 - 4; yy <= y1 + 3; yy++) {
      for (let xx = tx - 3; xx <= tx + 3; xx++) {
        if (getTile(xx, yy) === T.LEAVES) {
          setTileRaw(xx, yy, T.AIR);
          updateMapTile(xx, yy);
          leafCount++;
          if (leafCount % 2 === 0 && inViewX(xx) && inViewY(yy)) {
            spawnParticlesBurst((xx + 0.5) * TILE, (yy + 0.5) * TILE, ['#4f974d', '#78c062', '#2f6d3e'], 2, 95, 0.6, 4, 520);
          }
        }
      }
    }
    const totalWood = clamp(Math.round(trunkCount * 0.95 + Math.random() * 1.3), 2, 6);
    const first = Math.min(totalWood, 1 + Math.floor(Math.random() * 2));
    spawnDrop('wood', first, centerX, (ty + 0.5) * TILE, 1.1);
    if (totalWood - first > 0) spawnDrop('wood', totalWood - first, centerX + 8, (ty + 0.3) * TILE, 0.9);
    spawnChips(centerX, (ty + 0.5) * TILE, meta.chips, 12, 150, 0.7);
    Sound.breakTile(tile);
    camera.shake = Math.max(camera.shake, 3.2);
    refreshLightingNow();
    updateMapTile(tx, ty);
    refreshObjectivesUI();
    return;
  }

  setTileRaw(tx, ty, T.AIR);
  if (meta.drop) {
    const cnt = meta.min + Math.floor(Math.random() * (meta.max - meta.min + 1));
    spawnDrop(meta.drop, cnt, (tx + 0.5) * TILE, (ty + 0.5) * TILE, 1);
  }
  if (tile === T.CRYSTAL) stats.crystalMined++;
  if (tile === T.TORCH) stats.torchesPlaced = Math.max(0, stats.torchesPlaced - 1);
  spawnChips((tx + 0.5) * TILE, (ty + 0.5) * TILE, meta.chips, tile === T.LEAVES ? 5 : 11, 145, 0.72);
  Sound.breakTile(tile);
  camera.shake = Math.max(camera.shake, tile === T.LEAVES ? 0.8 : 2.6);
  if (tile === T.WORKBENCH || tile === T.FURNACE) refreshObjectivesUI();
  updateMapTile(tx, ty);
  refreshLightingNow();
  markInventoryChanged();
}

function tryRightAction() {
  if (player.dead || pausedByOverlay) return;
  if (player.placeCooldown > 0) return;
  const stack = selectedStack();
  if (!stack) {
    hint('empty-use', '快捷栏为空：按 Tab 打开背包与合成', 'info');
    return;
  }
  const def = ITEMS[stack.id];
  if (def.use === 'heal') {
    drinkPotion();
    player.placeCooldown = 0.35;
    return;
  }
  if (!def.place) {
    hint('no-place-' + stack.id, `${def.name}是合成材料，不能直接放置`, 'info');
    return;
  }
  const { tx, ty } = mouseTile();
  if (!inWorldTile(tx, ty)) return;
  if (tileDistanceToPlayer(tx, ty) > REACH_TILES * TILE + 10) {
    hint('place-reach', '距离太远：靠近一些再放置', 'warn');
    return;
  }
  if (getTile(tx, ty) !== T.AIR) {
    hint('place-occupied', '这里已经有方块或火把了', 'info');
    return;
  }
  const tile = def.place;
  const wallOK = hasBackwall(tx, ty);
  const adjacent = hasSolidNeighbor(tx, ty);
  if (tile === T.TORCH) {
    if (!wallOK && !adjacent) {
      hint('torch-support', '火把需要插在背景墙或紧邻实心方块的位置', 'warn');
      return;
    }
  } else if (!wallOK && !adjacent) {
    hint('block-support', '方块需要背景墙或紧邻方块支撑', 'warn');
    return;
  }
  if (TILES[tile].solid) {
    const rx = tx * TILE;
    const ry = ty * TILE;
    if (rectsOverlap(rx, ry, TILE, TILE, player.x - 1, player.y - 1, player.w + 2, player.h + 2)) {
      hint('place-self', '不能把方块放在自己身上', 'warn');
      return;
    }
    for (const mob of mobs) {
      if (!mob.gone && rectsOverlap(rx, ry, TILE, TILE, mob.x, mob.y, mob.w, mob.h)) {
        hint('place-mob', '有怪物挡在那里，无法放置', 'warn');
        return;
      }
    }
  }
  if (tile === T.PLANK || tile === T.BRICK) {
    // 允许普通建筑块贴合背景墙放置
  }

  setTileRaw(tx, ty, tile);
  consumeSelected(1);
  player.placeCooldown = 0.16;
  player.useAnim = 0.7;
  spawnPlaceParticles(tile, tx, ty);
  if (tile === T.TORCH) {
    Sound.torch();
    stats.torchesPlaced++;
    if (ty > world.origSurf[tx] + 1) stats.torchesUnderground++;
  } else {
    Sound.place();
  }
  if (tile === T.WORKBENCH) {
    stats.workbenchPlaced++;
    showToast('工作台已就位 · 靠近时可制作工具与武器', 'good');
  } else if (tile === T.FURNACE) {
    stats.furnacePlaced++;
    showToast('熔炉已就位 · 靠近时可冶炼金属与炼制药水', 'good');
  } else if (tile === T.CRYSTAL) {
    hint('crystal-place', '幽蓝水晶散发着柔和冷光', 'info');
  }
  updateMapTile(tx, ty);
  refreshLightingNow();
  markInventoryChanged();
  refreshObjectivesUI();
}

function spawnPlaceParticles(tile, tx, ty) {
  const cx = (tx + 0.5) * TILE;
  const cy = (ty + 0.5) * TILE;
  const colors = TILES[tile].chips;
  spawnParticlesBurst(cx, cy, colors, tile === T.TORCH ? 8 : 5, 70, 0.42, 3, 340);
  if (tile === T.TORCH) spawnParticlesBurst(cx, cy - 8, ['#ffd66a', '#ff9a42', '#fff2b0'], 4, 45, 0.55, 3, -60);
}

/* ------------------------- 掉落物实体 ------------------------- */

function spawnDrop(id, count, x, y, pop) {
  if (!id || count <= 0) return;
  const p = pop === undefined ? 1 : pop;
  drops.push({
    id,
    count,
    x: x - 8,
    y: y - 8,
    w: 16,
    h: 16,
    vx: (Math.random() - 0.5) * 125 * p,
    vy: (-155 - Math.random() * 95) * p,
    age: 0,
    bob: Math.random() * 6,
    onGround: false,
    magnet: false,
    magnetDelay: 0.24,
    noRoom: 0,
    gone: false,
  });
}

function updateDrops(dt) {
  const pcx = player.x + player.w / 2;
  const pcy = player.y + player.h / 2;
  for (const d of drops) {
    if (d.gone) continue;
    d.age += dt;
    d.bob += dt * 4.5;
    d.magnetDelay = Math.max(0, d.magnetDelay - dt);
    d.noRoom = Math.max(0, d.noRoom - dt);
    const cx = d.x + 8;
    const cy = d.y + 8;
    const dx = pcx - cx;
    const dy = pcy - cy;
    const dist = Math.hypot(dx, dy) || 1;

    if (!player.dead && d.magnetDelay <= 0 && d.noRoom <= 0 && dist < MAGNET_RADIUS) d.magnet = true;

    if (d.magnet && !player.dead) {
      const step = Math.min(dist, (300 + (MAGNET_RADIUS - dist) * 3.6) * dt);
      d.x += (dx / dist) * step;
      d.y += (dy / dist) * step;
      d.vx = 0;
      d.vy = 0;
      if (dist < 19) {
        const before = d.count;
        const rem = addItem(d.id, d.count, true);
        const got = before - rem;
        if (got > 0) {
          Sound.pickup();
          spawnPickupSparkle(pcx, pcy, d.id);
          queuePickupToast(d.id, got);
          markInventoryChanged();
        }
        if (rem <= 0) {
          d.gone = true;
        } else {
          d.count = rem;
          d.magnet = false;
          d.noRoom = 0.9;
          hint('bag-full', '背包已满，无法拾取更多物品', 'warn');
        }
      }
      continue;
    }

    // 简易弹跳重力
    const feetTy = Math.floor((d.y + d.h + 1) / TILE);
    const centerTx = Math.floor(cx / TILE);
    const grounded = solidAt(centerTx, feetTy) && d.y + d.h >= feetTy * TILE - 1.5 && d.vy >= 0;
    if (grounded) {
      d.y = feetTy * TILE - d.h;
      d.vy = 0;
      d.onGround = true;
      d.vx *= Math.pow(0.012, dt);
    } else {
      d.onGround = false;
      d.vy = Math.min(d.vy + 1420 * dt, 640);
      d.y += d.vy * dt;
      const nty = Math.floor((d.y + d.h) / TILE);
      if (d.vy > 0 && solidAt(Math.floor((d.x + 8) / TILE), nty)) {
        d.y = nty * TILE - d.h;
        if (d.vy > 130) {
          d.vy = -d.vy * 0.38;
          d.vx *= 0.72;
        } else {
          d.vy = 0;
          d.onGround = true;
        }
      } else if (d.vy < 0 && solidAt(Math.floor((d.x + 8) / TILE), Math.floor(d.y / TILE))) {
        d.y = (Math.floor(d.y / TILE) + 1) * TILE;
        d.vy = -d.vy * 0.25;
      }
    }
    const nx = d.x + d.vx * dt;
    const sideTx = Math.floor((nx + (d.vx > 0 ? d.w - 1 : 1)) / TILE);
    const midTy = Math.floor((d.y + 8) / TILE);
    if (!solidAt(sideTx, midTy)) d.x = nx;
    else d.vx *= -0.3;
    if (d.age > 180) d.gone = true;
  }
  if (drops.some((d) => d.gone)) drops = drops.filter((d) => !d.gone);
}

/* ------------------------- 目标进度辅助 ------------------------- */

function objectiveStates() {
  return [
    { key: 'wood', label: '砍树收集木头', done: stats.woodCollected >= 1 },
    { key: 'bench', label: '制作并放置工作台', done: stats.workbenchPlaced >= 1 },
    { key: 'pick', label: '打造一把镐子', done: stats.pickCrafted },
    { key: 'forge', label: '建造熔炉并冶炼金属', done: stats.furnacePlaced >= 1 && stats.ingotSmelted >= 1 },
    { key: 'torch', label: '深入洞穴并点亮火把', done: stats.deepest >= 8 && stats.torchesUnderground >= 1 },
  ];
}

function objectiveDoneCount() {
  return objectiveStates().filter((o) => o.done).length;
}

function currentDepthInfo() {
  if (!player) return { depth: 0, text: '地表', label: '地表 · 营地' };
  const tx = clamp(Math.floor((player.x + player.w / 2) / TILE), 0, WORLD_W - 1);
  const ty = Math.floor((player.y + player.h) / TILE);
  const depth = ty - world.origSurf[tx];
  if (depth <= 1) return { depth: Math.max(0, depth), text: '地表', label: '地表 · 营地' };
  if (depth <= 8) return { depth, text: `-${depth * 2}m`, label: `浅层洞穴 · -${depth * 2}m` };
  if (depth <= 20) return { depth, text: `-${depth * 2}m`, label: `地下洞穴 · -${depth * 2}m` };
  return { depth, text: `-${depth * 2}m`, label: `深暗洞穴 · -${depth * 2}m` };
}

function inViewX(tx) {
  return (tx + 1) * TILE > camera.x - 40 && tx * TILE < camera.x + VIEW_W + 40;
}

function inViewY(ty) {
  return (ty + 1) * TILE > camera.y - 40 && ty * TILE < camera.y + VIEW_H + 40;
}