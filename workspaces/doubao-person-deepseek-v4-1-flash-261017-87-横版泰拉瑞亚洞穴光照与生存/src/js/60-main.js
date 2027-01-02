'use strict';

/* ============================================================
 * TerraGlow · 60 主循环、时间推进、启动与自动化验收接口
 * ============================================================ */

let lastFrameMs = 0;
let booted = false;
let bootError = null;

function advanceWorldTime(dt) {
  worldTime += dt;
  tod += dt / DAY_LENGTH;
  while (tod >= 1) {
    tod -= 1;
    dayCount += 1;
  }
}

function simulate(dt) {
  if (!player) return;
  if (player.dead) {
    gameTime += dt;
    camera.shake = Math.max(0, camera.shake - dt * 26);
    updateParticles(dt);
    return;
  }
  if (pausedByOverlay) return;

  gameTime += dt;
  advanceWorldTime(dt);
  updatePlayer(dt);
  updateCamera(dt);
  updateMining(dt);
  updateDrops(dt);
  if (mouse.rightDown) tryRightAction();
  if (window.__tgMobAI !== false) {
    updateMobSpawner(dt);
    updateMobs(dt);
  }
  updateParticles(dt);
  if (pickupBufferTimer > 0) {
    pickupBufferTimer -= dt;
    if (pickupBufferTimer <= 0) flushPickupToast();
  }
  lightTimer -= dt;
  if (lightTimer <= 0 || lightDirty) refreshLightingNow();
}

function frame(now) {
  window.requestAnimationFrame(frame);
  if (!lastFrameMs) lastFrameMs = now;
  let dt = (now - lastFrameMs) / 1000;
  lastFrameMs = now;
  if (document.hidden) return;
  dt = clamp(dt, 0, 0.05);
  try {
    simulate(dt);
    renderFrame();
    updateUiTick(dt);
  } catch (err) {
    bootError = err;
    if (typeof console !== 'undefined' && console.error) console.error('[TerraGlow] frame error:', err);
  }
}

function boot() {
  try {
    initSprites();
    world = generateWorld(WORLD_SEED);
    lighting = new LightingSystem(world);
    resetSessionState();
    initRenderAssets();
    initMapBase();
    initUI();
    refreshLightingNow();
    refreshAllUI();
    drawMinimap();
    gameStarted = true;
    booted = true;
    document.body.dataset.ready = '1';
    renderFrame();
    lastFrameMs = performance.now();
    window.requestAnimationFrame(frame);
  } catch (err) {
    bootError = err;
    booted = false;
    document.body.dataset.ready = 'error';
    if (typeof console !== 'undefined' && console.error) console.error('[TerraGlow] boot error:', err);
    const shell = document.getElementById('gameShell');
    if (shell) {
      const box = document.createElement('div');
      box.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:#08101d;color:#ffd9a1;z-index:99;font:16px sans-serif;padding:40px;text-align:center;';
      box.textContent = '启动失败：' + (err && err.message ? err.message : String(err));
      shell.appendChild(box);
    }
  }
}

/* ============================================================
 * 调试与验收接口（供自动化测试使用，不影响正常游玩）
 * ============================================================ */

function cloneStacks(list) {
  return list.map((s) => (s ? { id: s.id, count: s.count } : null));
}

function findStandingSpot(tx, ty) {
  let best = null;
  let bestD = 1e9;
  for (let dy = -4; dy <= 5; dy++) {
    for (let dx = -4; dx <= 4; dx++) {
      const x = clamp(tx + dx, 2, WORLD_W - 3);
      const y = clamp(ty + dy, 3, WORLD_H - 6);
      if (getTile(x, y) !== T.AIR || getTile(x, y - 1) !== T.AIR) continue;
      const below = getTile(x, y + 1);
      if (!TILES[below].solid || below === T.WOOD || below === T.LEAVES) continue;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = { tx: x, floorTy: y + 1 };
      }
    }
  }
  return best;
}

function teleportToTile(tx, floorTy) {
  if (!player) return null;
  player.x = clamp((tx + 0.5) * TILE - player.w / 2, TILE, (WORLD_W - 1) * TILE - player.w);
  player.y = clamp(floorTy * TILE - player.h - 0.01, 0, WORLD_H * TILE - player.h - 1);
  player.vx = 0;
  player.vy = 0;
  player.onGround = false;
  player.coyote = 0;
  player.jumpBuffer = 0;
  snapCamera();
  refreshLightingNow();
  refreshAllUI();
  drawMinimap();
  return { x: player.x, y: player.y, tx, floorTy };
}

const debugApi = {
  ready() { return booted && !bootError; },
  error() { return bootError ? String(bootError && bootError.stack || bootError) : null; },
  getWorld() { return world; },
  getLighting() { return lighting; },
  getPlayer() { return player; },
  getMobs() { return mobs; },
  getDrops() { return drops; },
  getParticles() { return particles; },
  getDamageTexts() { return damageTexts; },

  snapshot() {
    if (!player || !world) return null;
    const depth = currentDepthInfo();
    return {
      gameTime,
      worldTime,
      tod,
      dayCount,
      pausedByOverlay,
      selectedSlot,
      hotbar: cloneStacks(hotbar),
      backpack: cloneStacks(backpack),
      player: {
        x: player.x, y: player.y, w: player.w, h: player.h,
        vx: player.vx, vy: player.vy, dir: player.dir,
        onGround: player.onGround, hp: player.hp, maxHp: player.maxHp,
        invuln: player.invuln, dead: player.dead, hurtFlash: player.hurtFlash,
      },
      camera: { x: camera.x, y: camera.y, shake: camera.shake },
      depth,
      objectives: objectiveStates(),
      objectiveDone: objectiveDoneCount(),
      stats: Object.assign({}, stats),
      mobs: mobs.filter((m) => !m.gone).map((m) => ({
        id: m.id, type: m.type, x: m.x, y: m.y, w: m.w, h: m.h,
        hp: m.hp, maxHp: m.maxHp, surface: m.surface, onGround: m.onGround, dir: m.dir,
      })),
      drops: drops.filter((d) => !d.gone).map((d) => ({ id: d.id, count: d.count, x: d.x, y: d.y, onGround: d.onGround })),
      particleCount: particles.length,
      damageTextCount: damageTexts.length,
      mining: { active: mining.active, tx: mining.tx, ty: mining.ty, progress: mining.progress },
      swordSwing: swordSwing ? { t: swordSwing.t, duration: swordSwing.duration, dir: swordSwing.dir } : null,
      lightMs: lighting.lastMs,
      lightSources: lighting.lastSources,
      lightTod: lighting.lastTod,
      world: { w: WORLD_W, h: WORLD_H, seed: world.seed, stats: world.stats, showcase: world.showcase, camp: world.camp, spawn: world.spawn },
    };
  },

  setTime(t) {
    tod = mod(t, 1);
    refreshLightingNow();
    refreshSkyHud();
    return tod;
  },

  advanceClock(seconds) {
    let t = seconds / DAY_LENGTH;
    while (t > 0) {
      const step = Math.min(t, 1);
      tod += step;
      while (tod >= 1) { tod -= 1; dayCount += 1; }
      t -= step;
    }
    refreshLightingNow();
    refreshSkyHud();
    return { tod, dayCount };
  },

  teleportToTile(tx, floorTy) {
    return teleportToTile(tx, floorTy);
  },

  teleportToPixel(x, y) {
    if (!player) return null;
    player.x = clamp(x, TILE, (WORLD_W - 1) * TILE - player.w);
    player.y = clamp(y, 0, WORLD_H * TILE - player.h - 1);
    player.vx = 0;
    player.vy = 0;
    player.onGround = false;
    snapCamera();
    refreshLightingNow();
    refreshAllUI();
    drawMinimap();
    return { x: player.x, y: player.y };
  },

  teleportToCave() {
    const sp = world.showcase;
    const spot = findStandingSpot(sp.tx, sp.ty);
    if (!spot) return null;
    const r = teleportToTile(spot.tx, spot.floorTy);
    return Object.assign({}, r, { spot });
  },

  findStandingSpot,

  tileToClient(tx, ty) {
    const r = canvas.getBoundingClientRect();
    const wx = (tx + 0.5) * TILE - camera.x;
    const wy = (ty + 0.5) * TILE - camera.y;
    return {
      x: r.left + (wx / VIEW_W) * r.width,
      y: r.top + (wy / VIEW_H) * r.height,
    };
  },

  setSelected(i) { selectSlot(i); return selectedSlot; },

  give(id, count) {
    if (!ITEMS[id]) return false;
    const n = count === undefined ? 1 : count;
    const ok = addItem(id, n, false);
    refreshAllUI();
    return ok;
  },

  giveAllForDemo() {
    addItem('wood', 24, true);
    addItem('stone', 24, true);
    addItem('planks', 16, true);
    addItem('copper_ingot', 8, true);
    addItem('iron_ingot', 8, true);
    addItem('copper_ore', 6, true);
    addItem('iron_ore', 6, true);
    addItem('workbench', 1, true);
    addItem('furnace', 1, true);
    addItem('wood_pickaxe', 1, true);
    addItem('copper_pickaxe', 1, true);
    addItem('iron_pickaxe', 1, true);
    addItem('wood_sword', 1, true);
    addItem('gold_sword', 1, true);
    addItem('healing_potion', 2, true);
    addItem('stone_brick', 8, true);
    refreshAllUI();
  },

  getTile(tx, ty) { return getTile(tx, ty); },
  tileId(name) { return T[name]; },
  skyState() { return getSkyState(tod); },
  invCount(id) { return countItem(id); },
  breakTile(tx, ty) { breakTileAt(tx, ty); return getTile(tx, ty); },
  setTile(tx, ty, tile) {
    if (!inWorldTile(tx, ty)) return false;
    setTileRaw(tx, ty, tile);
    updateMapTile(tx, ty);
    refreshLightingNow();
    drawMinimap();
    return true;
  },

  refreshLighting() { refreshLightingNow(); return lighting.lastMs; },

  lightAt(tx, ty) {
    if (!inWorldTile(tx, ty)) return null;
    const i = ty * WORLD_W + tx;
    const b = lighting.buffers;
    const r = b.skyR[i] + b.warmR[i] + b.crystalR[i];
    const g = b.skyG[i] + b.warmG[i] + b.crystalG[i];
    const bl = b.skyB[i] + b.warmB[i] + b.crystalB[i];
    return {
      r, g, b: bl,
      sky: lighting.skyStrength[i],
      warm: lighting.warm[i],
      crystal: lighting.crystal[i],
      brightness: lighting.brightnessAt(tx, ty),
      level: lighting.levelAt(tx, ty),
      tile: world.tiles[i],
    };
  },

  setHP(hp) {
    if (!player) return null;
    player.hp = clamp(hp, 1, player.maxHp);
    refreshVitalsUI();
    return player.hp;
  },

  hurt(amount) {
    if (!player || player.dead) return null;
    hurtPlayer(amount, player.x - 12);
    return player.hp;
  },

  kill() {
    if (player && !player.dead) killPlayer();
    return player ? player.dead : false;
  },

  respawn() { respawnPlayer(); return true; },

  spawnMob(type, tx, floorTy, surface) {
    if (!MOB_DEFS[type]) return null;
    const m = spawnMob(type, tx, floorTy, !!surface);
    return { id: m.id, type: m.type, x: m.x, y: m.y, hp: m.hp };
  },

  clearMobs() {
    mobs.length = 0;
    return true;
  },

  setMobAI(enabled) {
    window.__tgMobAI = !!enabled;
  },

  craft(recipeId) { return craftRecipe(recipeId); },

  openInventory() { openInventory(); return pausedByOverlay; },
  closeInventory() { closeInventory(); return pausedByOverlay; },
  openHelp() { openHelp(); return pausedByOverlay; },
  closeHelp() { closeHelp(); return pausedByOverlay; },

  step(dt) {
    const d = dt === undefined ? 1 / 60 : dt;
    simulate(d);
    renderFrame();
    updateUiTick(d);
    return true;
  },

  soundTest() {
    Sound.resume();
    Sound.uiClick();
    Sound.jump();
    Sound.land();
    Sound.mine(T.STONE);
    Sound.breakTile(T.STONE);
    Sound.breakTile(T.WOOD);
    Sound.pickup();
    Sound.sword(false);
    Sound.sword(true);
    Sound.hit();
    Sound.mobDie();
    Sound.hurt();
    Sound.torch();
    Sound.place();
    Sound.craft();
    Sound.drink();
    Sound.objective();
    Sound.death();
    Sound.respawn();
    return { enabled: Sound.enabled, hasCtx: !!Sound.ctx, state: Sound.ctx ? Sound.ctx.state : 'none' };
  },

  render() { renderFrame(); return true; },
};

window.__terraglow = debugApi;

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}