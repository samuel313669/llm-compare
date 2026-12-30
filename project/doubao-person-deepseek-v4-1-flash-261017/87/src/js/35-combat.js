'use strict';

/* ============================================================
 * TerraGlow · 35 战斗、怪物生成与追击、受伤 / 死亡 / 重生、粒子与飘字
 * ============================================================ */

let mobs = [];
let mobSeq = 1;
let mobSpawnTimer = 2.1;

const MOB_DEFS = {
  slime: { w: 28, h: 24, hp: 30, contact: 10, name: '苔藓史莱姆' },
  zombie: { w: 22, h: 42, hp: 56, contact: 20, name: '洞穴僵尸' },
};

const SLIME_COLORS = [
  { body: '#5fbf76', light: '#a8ef9c', dark: '#358555', eye: '#173322' },
  { body: '#4f9bd8', light: '#9edcff', dark: '#2f689c', eye: '#13263a' },
  { body: '#8b6fd4', light: '#c9b5ff', dark: '#593f99', eye: '#21193a' },
];

/* ------------------------- 粒子与飘字 ------------------------- */

function spawnParticlesBurst(x, y, colors, count, speed, life, size, gravity) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * TAU;
    const s = speed * (0.35 + Math.random() * 0.8);
    const l = life * (0.65 + Math.random() * 0.6);
    particles.push({
      x,
      y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s - speed * 0.25,
      g: gravity === undefined ? 620 : gravity,
      life: l,
      maxLife: l,
      size: Math.round(size * (0.65 + Math.random() * 0.75)),
      color: colors[Math.floor(Math.random() * colors.length)],
      drag: 0.35,
      spark: false,
    });
  }
}

function spawnChips(x, y, colors, count, speed, life) {
  spawnParticlesBurst(x, y, colors, count, speed || 120, life || 0.5, 4, 740);
}

function spawnDust(x, y, count) {
  for (let i = 0; i < count; i++) {
    const l = 0.24 + Math.random() * 0.22;
    particles.push({
      x: x + (Math.random() - 0.5) * 14,
      y: y - 2 - Math.random() * 3,
      vx: (Math.random() - 0.5) * 55,
      vy: -12 - Math.random() * 28,
      g: 40,
      life: l,
      maxLife: l,
      size: 2 + Math.round(Math.random() * 2),
      color: Math.random() < 0.5 ? 'rgba(202,184,154,0.75)' : 'rgba(140,123,100,0.7)',
      drag: 0.25,
      spark: false,
    });
  }
}

function spawnAmbientPuff(x, y, color, count) {
  for (let i = 0; i < count; i++) {
    const l = 0.4 + Math.random() * 0.4;
    particles.push({
      x: x + (Math.random() - 0.5) * 16,
      y: y + (Math.random() - 0.5) * 10,
      vx: (Math.random() - 0.5) * 34,
      vy: -20 - Math.random() * 36,
      g: -20,
      life: l,
      maxLife: l,
      size: 4 + Math.round(Math.random() * 4),
      color,
      drag: 0.2,
      spark: false,
    });
  }
}

function spawnPickupSparkle(x, y, itemId) {
  const c = (ITEMS[itemId] && ITEMS[itemId].color) || '#ffd37a';
  spawnParticlesBurst(x, y, [c, '#fff2c4', '#ffd37a'], 5, 62, 0.45, 3, -90);
}

function spawnHealEffect(x, y) {
  spawnParticlesBurst(x, y, ['#8df0a8', '#ff9ab0', '#fff1c4', '#bcffd0'], 14, 95, 0.8, 4, -120);
}

function spawnDamageText(x, y, text, color, big) {
  damageTexts.push({
    x: x + (Math.random() - 0.5) * 10,
    y,
    text: String(text),
    color: color || '#fff4d6',
    big: !!big,
    life: big ? 1.0 : 0.78,
    maxLife: big ? 1.0 : 0.78,
    vy: big ? -44 : -36,
    vx: (Math.random() - 0.5) * 18,
  });
}

function updateParticles(dt) {
  for (const p of particles) {
    p.life -= dt;
    if (p.life <= 0) continue;
    p.vy += p.g * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const f = Math.pow(1 - p.drag, dt * 3);
    p.vx *= f;
    p.vy *= f;
  }
  if (particles.length && particles[0].life <= 0) particles = particles.filter((p) => p.life > 0);
  else if (particles.some((p) => p.life <= 0)) particles = particles.filter((p) => p.life > 0);

  for (const t of damageTexts) {
    t.life -= dt;
    t.y += t.vy * dt;
    t.x += t.vx * dt;
    t.vy *= Math.pow(0.2, dt);
  }
  if (damageTexts.some((t) => t.life <= 0)) damageTexts = damageTexts.filter((t) => t.life > 0);
}

/* ------------------------- 剑击与怪物受伤 ------------------------- */

function trySwordAttack() {
  if (player.dead || pausedByOverlay || player.attackCooldown > 0) return 0;
  const stack = selectedStack();
  if (!stack) return 0;
  const def = ITEMS[stack.id];
  if (!def || def.tool !== 'sword') return 0;

  player.attackCooldown = def.swing;
  player.useAnim = 1;
  swordSwing = { t: 0, duration: def.swing, dir: player.dir, heavy: stack.id === 'gold_sword' };
  Sound.sword(swordSwing.heavy);

  const pc = playerCenter();
  let hits = 0;
  for (const mob of mobs) {
    if (mob.gone) continue;
    const mx = mob.x + mob.w / 2;
    const my = mob.y + mob.h / 2;
    const dx = mx - pc.x;
    const dy = my - pc.y;
    const forward = dx * player.dir;
    if (forward > -10 && forward < 76 && Math.abs(dy) < 58) {
      const dmg = Math.max(1, Math.round(def.dmg * (0.9 + Math.random() * 0.2)));
      damageMob(mob, dmg, player.dir, swordSwing.heavy ? 365 : 295);
      hits++;
    }
  }
  if (hits > 0) {
    camera.shake = Math.max(camera.shake, 4.6);
    spawnSlashSparks(pc.x + player.dir * 34, pc.y - 2, swordSwing.heavy);
  }
  return hits;
}

function spawnSlashSparks(x, y, heavy) {
  const colors = heavy ? ['#fff3a8', '#ffd257', '#ffffff'] : ['#fff1d4', '#e6c995', '#ffffff'];
  spawnParticlesBurst(x, y, colors, 6, 125, 0.28, 3, 100);
}

function damageMob(mob, dmg, dir, knock) {
  if (mob.gone) return;
  mob.hp -= dmg;
  stats.damageDealt += dmg;
  mob.hurt = 0.22;
  mob.flash = 0.16;
  mob.hpShow = 2.6;
  mob.vx = dir * (knock || 290);
  mob.vy = -195;
  mob.onGround = false;
  spawnDamageText(mob.x + mob.w / 2, mob.y - 4, dmg, mob.type === 'zombie' ? '#ffe2b0' : '#e9ffd4', false);
  const colors = mob.type === 'zombie' ? ['#90b265', '#6a8e52', '#d7d0b8'] : [SLIME_COLORS[mob.colorIdx].light, SLIME_COLORS[mob.colorIdx].body, '#ffffff'];
  spawnParticlesBurst(mob.x + mob.w / 2, mob.y + mob.h / 2, colors, 8, 145, 0.42, 4, 500);
  Sound.hit();
  if (mob.hp <= 0) killMob(mob);
}

function killMob(mob) {
  if (mob.gone) return;
  mob.gone = true;
  stats.mobsKilled++;
  const cx = mob.x + mob.w / 2;
  const cy = mob.y + mob.h / 2;
  if (mob.type === 'slime') {
    const c = SLIME_COLORS[mob.colorIdx];
    spawnParticlesBurst(cx, cy, [c.light, c.body, c.dark, '#e8fff1'], 16, 185, 0.62, 6, 560);
    spawnDrop('gel', 1 + (Math.random() < 0.3 ? 1 : 0), cx, cy, 1);
  } else {
    spawnParticlesBurst(cx, cy, ['#8ca96a', '#5d5041', '#cabfa8', '#4a4f5c'], 18, 170, 0.7, 6, 520);
    spawnDrop('gel', 1, cx, cy, 1);
    if (Math.random() < 0.16) spawnDrop('healing_potion', 1, cx + 6, cy - 4, 1.1);
  }
  Sound.mobDie();
  camera.shake = Math.max(camera.shake, 5.2);
}

/* ------------------------- 玩家受伤 / 死亡 / 重生 ------------------------- */

function hurtPlayer(dmg, sourceX) {
  if (player.dead || player.invuln > 0 || pausedByOverlay) return;
  player.hp = Math.max(0, player.hp - dmg);
  stats.damageTaken += dmg;
  player.invuln = 0.95;
  player.hurtFlash = 0.3;
  camera.shake = Math.max(camera.shake, 10);
  Sound.hurt();
  const pc = playerCenter();
  spawnDamageText(pc.x, player.y + 4, '-' + dmg, '#ff7d84', true);
  spawnParticlesBurst(pc.x, pc.y, ['#ff6f7f', '#ffb0b6', '#b93142'], 12, 150, 0.55, 4, 540);
  const dir = pc.x >= sourceX ? 1 : -1;
  player.vx = dir * 255;
  player.vy = -235;
  player.onGround = false;
  refreshVitalsUI();
  const ho = document.getElementById('hud');
  if (ho) {
    ho.classList.remove('hurt-pulse');
    void ho.offsetWidth;
    ho.classList.add('hurt-pulse');
  }
  if (player.hp <= 0) killPlayer();
}

function killPlayer() {
  if (player.dead) return;
  player.dead = true;
  player.deathTimer = 0;
  player.vx = 0;
  player.vy = 0;
  mouse.leftDown = false;
  mouse.rightDown = false;
  mining.active = false;
  swordSwing = null;
  Sound.death();
  const pc = playerCenter();
  spawnParticlesBurst(pc.x, pc.y, ['#ffcf8a', '#ff8c68', '#5a2b33', '#fff1d4'], 22, 170, 0.9, 5, 180);
  if (typeof showDeathOverlay === 'function') showDeathOverlay();
}

function respawnPlayer() {
  if (!player.dead) return;
  const oldX = player.x + player.w / 2;
  const oldY = player.y + player.h / 2;
  spawnAmbientPuff(oldX, oldY, 'rgba(255,206,140,0.45)', 10);
  player.dead = false;
  player.deathTimer = 0;
  player.hp = player.maxHp;
  player.x = world.spawn.x;
  player.y = world.spawn.y;
  player.vx = 0;
  player.vy = 0;
  player.dir = 1;
  player.onGround = true;
  player.invuln = 2.4;
  player.hurtFlash = 0;
  swordSwing = null;
  mining.active = false;
  mining.progress = 0;
  snapCamera();
  // 清理营地附近的怪物，避免出生即被围攻
  for (const mob of mobs) {
    if (mob.gone) continue;
    const mx = mob.x + mob.w / 2;
    const my = mob.y + mob.h / 2;
    if (Math.hypot(mx - (world.spawn.x + 10), my - (world.spawn.y + 20)) < 14 * TILE) {
      mob.gone = true;
      spawnAmbientPuff(mx, my, 'rgba(128,150,170,0.45)', 6);
    }
  }
  mobs = mobs.filter((m) => !m.gone);
  if (typeof hideDeathOverlay === 'function') hideDeathOverlay();
  spawnHealEffect(player.x + player.w / 2, player.y + player.h / 2);
  Sound.respawn();
  refreshVitalsUI();
  markInventoryChanged();
  showToast('你在营火旁重燃希望 · 携带的物品完好无损', 'good');
}

/* ------------------------- 怪物生成 ------------------------- */

function spawnMob(type, tx, groundTy, surface) {
  const def = MOB_DEFS[type];
  const mob = {
    id: mobSeq++,
    type,
    x: tx * TILE + (TILE - def.w) / 2,
    y: groundTy * TILE - def.h,
    w: def.w,
    h: def.h,
    vx: 0,
    vy: 0,
    dir: Math.random() < 0.5 ? -1 : 1,
    onGround: true,
    blockedX: false,
    blockedY: false,
    hp: def.hp,
    maxHp: def.hp,
    hurt: 0,
    flash: 0,
    hpShow: 0,
    age: 0,
    gone: false,
    surface: !!surface,
    hopT: 0.4 + Math.random() * 0.5,
    squash: 0,
    burn: 0,
    anim: Math.random() * 6,
    colorIdx: Math.floor(Math.random() * SLIME_COLORS.length),
    dirTimer: 1.5 + Math.random() * 2.5,
  };
  mobs.push(mob);
  return mob;
}

function isSpawnableSurface(tx) {
  if (tx < 4 || tx > WORLD_W - 5) return false;
  const sy = world.origSurf[tx];
  if (getTile(tx, sy) !== T.GRASS) return false;
  if (getTile(tx, sy - 1) !== T.AIR || getTile(tx, sy - 2) !== T.AIR) return false;
  if (getTile(tx, sy - 3) === T.WOOD) return false;
  return true;
}

function playerTilePos() {
  return {
    tx: clamp(Math.floor((player.x + player.w / 2) / TILE), 0, WORLD_W - 1),
    ty: clamp(Math.floor((player.y + player.h / 2) / TILE), 0, WORLD_H - 1),
  };
}

function trySpawnSurfaceMob() {
  if (mobs.length >= 10) return false;
  const ptx = playerTilePos().tx;
  const sides = Math.random() < 0.5 ? [-1, 1] : [1, -1];
  for (const side of sides) {
    for (let n = 0; n < 9; n++) {
      const dist = 21 + Math.floor(Math.random() * 7);
      const tx = clamp(ptx + side * dist, 4, WORLD_W - 5);
      if (Math.abs(tx - ptx) < 20) continue;
      if (!isSpawnableSurface(tx)) continue;
      const type = Math.random() < 0.56 ? 'slime' : 'zombie';
      spawnMob(type, tx, world.origSurf[tx], true);
      return true;
    }
  }
  return false;
}

function trySpawnCaveMob() {
  if (mobs.length >= 10) return false;
  const pt = playerTilePos();
  const minTx = Math.max(4, pt.tx - 30);
  const maxTx = Math.min(WORLD_W - 5, pt.tx + 30);
  const minTy = Math.max(10, pt.ty - 20);
  const maxTy = Math.min(WORLD_H - 5, pt.ty + 20);
  const dark = [];
  const dim = [];
  for (let tx = minTx; tx <= maxTx; tx++) {
    if (Math.abs(tx - pt.tx) < 7) continue;
    const y0 = Math.max(world.origSurf[tx] + 7, pt.ty - 20, 10);
    for (let ty = y0; ty <= maxTy; ty++) {
      if (getTile(tx, ty) !== T.AIR || getTile(tx, ty - 1) !== T.AIR) continue;
      const ground = getTile(tx, ty + 1);
      if (!TILES[ground].solid || ground === T.WOOD || ground === T.LEAVES) continue;
      const wx = (tx + 0.5) * TILE;
      const wy = (ty + 0.5) * TILE;
      const onScreen = wx > camera.x - 70 && wx < camera.x + VIEW_W + 70 && wy > camera.y - 70 && wy < camera.y + VIEW_H + 70;
      if (onScreen) continue;
      let crowded = false;
      for (const m of mobs) {
        if (m.gone) continue;
        if (Math.abs((m.x + m.w / 2) / TILE - (tx + 0.5)) < 4 && Math.abs((m.y + m.h / 2) / TILE - (ty + 0.5)) < 4) { crowded = true; break; }
      }
      if (crowded) continue;
      const b = lighting.brightnessAt(tx, ty);
      if (b < 0.38) dark.push({ tx, ty });
      else if (b < 0.55) dim.push({ tx, ty });
    }
  }
  const pool = dark.length ? dark : dim;
  if (!pool.length) return false;
  const pick = pool[Math.floor(Math.random() * pool.length)];
  const type = Math.random() < 0.68 ? 'slime' : 'zombie';
  spawnMob(type, pick.tx, pick.ty + 1, false);
  return true;
}

function updateMobSpawner(dt) {
  mobSpawnTimer -= dt;
  if (mobSpawnTimer > 0) return;
  mobSpawnTimer = 1.25 + Math.random() * 1.35;
  if (mobs.length >= 10) return;
  const st = getSkyState(tod);
  let surfaceCount = 0;
  let caveCount = 0;
  for (const m of mobs) {
    if (m.gone) continue;
    if (m.surface) surfaceCount++;
    else caveCount++;
  }
  const wantSurface = st.daylight < 0.58 ? 4 : 0;
  const wantCave = 4;
  const canSurface = surfaceCount < wantSurface;
  const canCave = caveCount < wantCave;
  if (!canSurface && !canCave) return;
  const trySurface = () => canSurface && surfaceCount < wantSurface && trySpawnSurfaceMob();
  const tryCave = () => canCave && caveCount < wantCave && trySpawnCaveMob();
  if (canSurface && canCave) {
    // 地表与洞窟交替补充，避免只刷一边导致另一侧长时间空缺
    if (surfaceCount <= caveCount) {
      if (!trySurface()) tryCave();
    } else {
      if (!tryCave()) trySurface();
    }
  } else if (canSurface) {
    trySurface();
  } else {
    tryCave();
  }
}

/* ------------------------- 怪物行为 ------------------------- */

function updateMobs(dt) {
  const st = getSkyState(tod);
  const pc = playerCenter();
  for (const mob of mobs) {
    if (mob.gone) continue;
    mob.age += dt;
    mob.hurt = Math.max(0, mob.hurt - dt);
    mob.flash = Math.max(0, mob.flash - dt);
    mob.hpShow = Math.max(0, mob.hpShow - dt);
    mob.anim += dt;

    // 地表怪物在清晨阳光下逐渐化为烟尘
    if (mob.surface && st.daylight > 0.62 && mob.age > 2.2) {
      mob.burn += dt;
      if (Math.random() < dt * 9) spawnAmbientPuff(mob.x + mob.w / 2, mob.y + 6, 'rgba(255,196,125,0.55)', 1);
      if (mob.burn > 1.15) {
        mob.gone = true;
        spawnAmbientPuff(mob.x + mob.w / 2, mob.y + mob.h / 2, 'rgba(170,184,199,0.55)', 6);
        continue;
      }
    } else {
      mob.burn = 0;
    }

    const mcx = mob.x + mob.w / 2;
    const mcy = mob.y + mob.h / 2;
    const dxp = pc.x - mcx;
    const dyp = pc.y - mcy;
    const dist = Math.hypot(dxp, dyp);
    if (dist > 54 * TILE) {
      mob.gone = true;
      continue;
    }

    if (mob.type === 'slime') {
      mob.hopT -= dt;
      if (mob.onGround) {
        mob.vx = approach(mob.vx, 0, 440 * dt);
        mob.squash = Math.max(0, mob.squash - dt * 5);
        if (mob.hopT <= 0 && !player.dead) {
          mob.hopT = 0.9 + Math.random() * 0.55;
          mob.dir = dxp >= 0 ? 1 : -1;
          const aggro = dist < 16 * TILE;
          if (!aggro && Math.random() < 0.35) mob.dir *= -1;
          mob.vx = mob.dir * (aggro ? 96 : 54) * (mob.surface ? 1 : 0.84);
          mob.vy = -350;
          mob.onGround = false;
          mob.squash = 1;
        }
      }
      mob.vy = Math.min(mob.vy + 1500 * dt, 760);
      const wasGround = mob.onGround;
      moveBodyX(mob, mob.vx * dt);
      if (mob.blockedX) mob.vx *= -0.35;
      moveBodyY(mob, mob.vy * dt);
      if (mob.onGround && !wasGround) mob.squash = 1;
    } else {
      const chase = dist < 23 * TILE && !player.dead;
      if (chase) {
        mob.dir = dxp >= 0 ? 1 : -1;
      } else {
        mob.dirTimer -= dt;
        if (mob.dirTimer <= 0) {
          mob.dirTimer = 1.7 + Math.random() * 2.4;
          mob.dir *= -1;
        }
      }
      const targetSpeed = chase ? mob.dir * (mob.surface ? 56 : 46) : mob.dir * 17;
      mob.vx = approach(mob.vx, targetSpeed, (mob.onGround ? 520 : 250) * dt);

      const frontX = mob.dir > 0 ? mob.x + mob.w + 4 : mob.x - 4;
      const frontTx = Math.floor(frontX / TILE);
      const bodyTy = Math.floor((mob.y + mob.h - 8) / TILE);
      const footTy = Math.floor((mob.y + mob.h - 1) / TILE);
      const ahead = solidAt(frontTx, footTy) || solidAt(frontTx, bodyTy);
      const playerAbove = player.y + player.h < mob.y - 9 && dist < 155;
      if (mob.onGround && chase && (ahead || playerAbove)) {
        mob.vy = -440;
        mob.onGround = false;
        spawnDust(mcx, mob.y + mob.h, 3);
      }

      mob.vy = Math.min(mob.vy + 1600 * dt, 760);
      moveBodyX(mob, mob.vx * dt);
      if (mob.blockedX && !chase) mob.dir *= -1;
      moveBodyY(mob, mob.vy * dt);
      if (mob.onGround && ahead && chase && mob.blockedX) mob.vy = -440;

      // 僵尸贴着地形行走时的视觉摇晃
      mob.wobble = Math.sin(mob.anim * 8) * Math.min(1, Math.abs(mob.vx) / 50);
    }

    // 世界横向边界
    if (mob.x < TILE) { mob.x = TILE; mob.vx = Math.abs(mob.vx); mob.dir = 1; }
    if (mob.x > (WORLD_W - 1) * TILE - mob.w) {
      mob.x = (WORLD_W - 1) * TILE - mob.w;
      mob.vx = -Math.abs(mob.vx);
      mob.dir = -1;
    }

    // 接触伤害
    if (!player.dead && rectsOverlap(player.x + 2, player.y + 2, player.w - 4, player.h - 4, mob.x + 2, mob.y + 2, mob.w - 4, mob.h - 4)) {
      const dmg = mob.type === 'zombie' ? 20 : 10;
      hurtPlayer(dmg, mcx);
    }
  }
  if (mobs.some((m) => m.gone)) mobs = mobs.filter((m) => !m.gone);
}