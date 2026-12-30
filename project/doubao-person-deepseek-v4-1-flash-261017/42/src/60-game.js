/* ============================================================
   60-game.js — 主控制器（阶段3完整版）
   · 状态机：title / playing / paused / dead / victory
   · 玩家第一人称移动（WASD + 方向键 + 鼠标转向）、圆形碰撞体与墙壁滑动
   · 射击：左键 / 空格 → 后坐力 + 枪口火光 + Web Audio 合成枪声 + 2D 射线命中
   · 敌人 / 拾取物 / 出口：通过 55-entities.js 驱动，击杀得分、解封出口、通关/阵亡结算
   · 像素武器（58-weapon.js）经 overlayPass 画在低分辨率画布上
   · 主循环、HUD、透明小地图、最高分记录与调试 / 自动化测试接口
   ============================================================ */

const canvasEl = $('scene');
const stageEl = $('stage');
const textures = createTextures();
const sprites = createSprites();
const renderer = new Renderer(canvasEl, MAP, textures);
const input = new InputManager(canvasEl);
const minimap = new Minimap($('minimap'), MAP);
const weapon = new Weapon();
const audio = new AudioSys();

/* 玩家运动参数（格/秒、弧度/秒） */
const PLAYER_CFG = {
  radius: 0.24,
  walkSpeed: 3.0,
  backSpeed: 2.35,
  sprintMul: 1.45,
  turnSpeed: 2.5,
  mouseSens: 0.0026,
  bobHeight: 1.3,
  bobFreq: 4.2,
};
const START_AMMO = 20;
const BEST_KEY = 'raycast_dungeon_best_v1';

const state = {
  mode: 'title',            // title | playing | paused | dead | victory
  time: 0,                  // 全局时间（标题待机镜头 / 动画用）
  elapsed: 0,               // 本局游戏计时
  exitUnlocked: false,
  hurtT: 0,                 // 受击后红屏衰减计时
  shakeT: 0,                // 镜头震动计时
  flash: 0,                 // 受伤红晕强度 0..1
  dryCooldown: 0,           // 空仓提示节流
  gateHintT: 0,             // 封印闸门提示节流
  victoryBonus: 0,
  best: 0,
  newBest: false,
  toastLog: [],
  player: {
    x: MAP.start.x, y: MAP.start.y, angle: MAP.startAngle,
    health: 100, maxHealth: 100, ammo: START_AMMO, maxAmmo: 60,
    score: 0, kills: 0, shots: 0, hits: 0,
    moving: false, bobPhase: 0, bobAmount: 0, horizonOffset: 0, lastStepIdx: 0,
  },
};

/* ============================================================
   最高分持久化（localStorage，失败时静默降级为内存记录）
   ============================================================ */
function loadBest() {
  try {
    const v = parseInt(window.localStorage.getItem(BEST_KEY), 10);
    return isFinite(v) && v > 0 ? v : 0;
  } catch (err) { return 0; }
}
function saveBest(v) {
  try { window.localStorage.setItem(BEST_KEY, String(v)); } catch (err) { /* 忽略 */ }
}
function updateTitleBest() {
  const el = $('titleBest');
  if (!el) return;
  if (state.best > 0) {
    el.textContent = '最高分  ' + padScore(state.best);
    el.classList.remove('hidden');
  } else {
    el.classList.add('hidden');
  }
}
state.best = loadBest();

/* ============================================================
   圆形碰撞体 vs 网格墙 + 轴分离滑动移动
   ============================================================ */
function circleHitsWall(map, x, y, r) {
  const minX = Math.floor(x - r), maxX = Math.floor(x + r);
  const minY = Math.floor(y - r), maxY = Math.floor(y + r);
  for (let cy = minY; cy <= maxY; cy++) {
    for (let cx = minX; cx <= maxX; cx++) {
      if (!isSolidCell(map, cx, cy)) continue;
      const nx = clamp(x, cx, cx + 1), ny = clamp(y, cy, cy + 1);
      const dx = x - nx, dy = y - ny;
      if (dx * dx + dy * dy < r * r) return true;
    }
  }
  return false;
}

/* X / Y 分量分别求解：撞墙时被挡的分量停下，另一分量继续 → 沿墙滑动；子步进防穿墙 */
function moveWithCollision(map, ent, dx, dy, radius) {
  const total = Math.hypot(dx, dy);
  if (total < 1e-9) return { hitX: false, hitY: false, moved: 0 };
  const steps = Math.max(1, Math.ceil(total / (radius * 0.5)));
  const sx = dx / steps, sy = dy / steps;
  let hitX = false, hitY = false, movedX = 0, movedY = 0;
  for (let i = 0; i < steps; i++) {
    if (!circleHitsWall(map, ent.x + sx, ent.y, radius)) { ent.x += sx; movedX += sx; }
    else hitX = true;
    if (!circleHitsWall(map, ent.x, ent.y + sy, radius)) { ent.y += sy; movedY += sy; }
    else hitY = true;
  }
  return { hitX, hitY, moved: Math.hypot(movedX, movedY) };
}

/* ============================================================
   轻量反馈：toast、命中标记、受伤红晕、镜头震动
   ============================================================ */
function showToast(text, kind) {
  const box = $('toasts');
  if (box) {
    while (box.children.length >= 4) box.removeChild(box.firstChild);
    const el = document.createElement('div');
    el.className = 'toast' + (kind ? ' ' + kind : '');
    el.textContent = text;
    box.appendChild(el);
    window.setTimeout(function () { el.classList.add('out'); }, 1300);
    window.setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 1800);
  }
  state.toastLog.push({ text: text, kind: kind || '', at: +state.elapsed.toFixed(2) });
  if (state.toastLog.length > 30) state.toastLog.shift();
}

function triggerHitmark() {
  const hm = $('hitmark');
  if (!hm) return;
  hm.classList.remove('show');
  void hm.offsetWidth;
  hm.classList.add('show');
}

function updateFlashDom() {
  const el = $('flash');
  if (el) el.style.opacity = state.flash.toFixed(3);
}

function flashDamage(strength) {
  state.flash = Math.max(state.flash, clamp(strength, 0, 1));
  updateFlashDom();
}

function shakeOffsetY() {
  if (state.shakeT <= 0) return 0;
  return Math.sin(state.time * 92 + state.elapsed * 57) * (state.shakeT / 0.16) * 2.4;
}

/* ============================================================
   玩家更新
   ============================================================ */
function updatePlayer(dt) {
  const p = state.player;
  let fwd = (input.isDown('KeyW') || input.isDown('ArrowUp') ? 1 : 0) - (input.isDown('KeyS') || input.isDown('ArrowDown') ? 1 : 0);
  let strafe = (input.isDown('KeyD') ? 1 : 0) - (input.isDown('KeyA') ? 1 : 0);
  const turn = (input.isDown('ArrowRight') ? 1 : 0) - (input.isDown('ArrowLeft') ? 1 : 0);
  const mdx = input.consumeMouseDX();
  input.consumeMouseDY();
  p.angle = wrapAngle(p.angle + turn * PLAYER_CFG.turnSpeed * dt + mdx * PLAYER_CFG.mouseSens);

  if (fwd !== 0 || strafe !== 0) {
    const len = Math.hypot(fwd, strafe);
    fwd /= len; strafe /= len;
  }
  const sprint = input.isDown('ShiftLeft') || input.isDown('ShiftRight');
  let speed = fwd < 0 ? PLAYER_CFG.backSpeed : PLAYER_CFG.walkSpeed;
  if (sprint && fwd >= 0) speed *= PLAYER_CFG.sprintMul;

  const dirX = Math.cos(p.angle), dirY = Math.sin(p.angle);
  const rightX = -dirY, rightY = dirX;
  const vx = (dirX * fwd + rightX * strafe) * speed;
  const vy = (dirY * fwd + rightY * strafe) * speed;

  let moved = 0;
  if (vx !== 0 || vy !== 0) {
    moved = moveWithCollision(MAP, p, vx * dt, vy * dt, PLAYER_CFG.radius).moved;
  }
  p.moving = moved > 1e-4;
  if (p.moving) {
    p.bobPhase += moved * PLAYER_CFG.bobFreq;
    if (p.bobPhase > TAU * 64) p.bobPhase -= TAU * 64;
    p.bobAmount += (1 - p.bobAmount) * Math.min(1, dt * 10);
    const stepIdx = Math.floor(p.bobPhase / Math.PI);
    if (stepIdx !== p.lastStepIdx) {
      p.lastStepIdx = stepIdx;
      audio.play('step');
    }
  } else {
    p.bobAmount += (0 - p.bobAmount) * Math.min(1, dt * 8);
    if (p.bobAmount < 0.01) { p.bobAmount = 0; p.bobPhase = 0; p.lastStepIdx = 0; }
  }
  p.horizonOffset = Math.sin(p.bobPhase) * PLAYER_CFG.bobHeight * p.bobAmount;
}

/* ============================================================
   射击
   ============================================================ */
function handleFiring() {
  const fresh = input.consumeFire();
  const held = input.mouseDown || input.isDown('Space');
  if (!fresh && !held) return;
  if (!weapon.canFire()) return;
  const p = state.player;
  if (p.ammo <= 0) {
    if (fresh && state.dryCooldown <= 0) {
      state.dryCooldown = 0.4;
      weapon.dryClick();
      audio.play('dry');
      showToast('弹药耗尽！去找弹药箱', 'warn');
    }
    return;
  }
  fireShot();
}

function fireShot() {
  const p = state.player;
  p.ammo--;
  p.shots++;
  weapon.trigger();
  audio.play('gunshot');
  state.shakeT = 0.09;
  const res = fireHitscan();
  if (res.hit) {
    p.hits++;
    triggerHitmark();
    audio.play('hit');
  }
  updateHud();
}

/* ============================================================
   HUD 刷新（带缓存，只在数值变化时写 DOM）
   ============================================================ */
const hudCache = { hp: -1, hpCls: '?', ammo: -1, ammoMax: -1, score: -1, kills: -1, time: '?', objective: '?', ammoWarn: '?' };

function updateHud() {
  const p = state.player;
  const hp = Math.round(clamp(p.health, 0, 100));
  if (hudCache.hp !== hp) {
    hudCache.hp = hp;
    const fill = $('hpFill');
    if (fill) fill.style.transform = 'scaleX(' + (hp / 100).toFixed(3) + ')';
    const num = $('hpNum');
    if (num) num.textContent = String(hp);
  }
  const hpCls = hp <= 30 ? 'low' : hp <= 60 ? 'mid' : '';
  if (hudCache.hpCls !== hpCls) {
    hudCache.hpCls = hpCls;
    const fill = $('hpFill');
    if (fill) fill.className = 'hp-fill' + (hpCls ? ' ' + hpCls : '');
  }
  if (hudCache.ammo !== p.ammo) {
    hudCache.ammo = p.ammo;
    const el = $('ammoNum');
    if (el) el.textContent = String(p.ammo);
  }
  if (hudCache.ammoMax !== p.maxAmmo) {
    hudCache.ammoMax = p.maxAmmo;
    const el = $('ammoMaxNum');
    if (el) el.textContent = String(p.maxAmmo);
  }
  const lowAmmo = p.ammo <= 4 ? 'low' : '';
  if (hudCache.ammoWarn !== lowAmmo) {
    hudCache.ammoWarn = lowAmmo;
    const el = $('ammoNum');
    if (el) el.style.color = lowAmmo ? '#ff7460' : '';
  }
  if (hudCache.score !== p.score) {
    hudCache.score = p.score;
    const el = $('scoreNum');
    if (el) el.textContent = padScore(p.score);
  }
  if (hudCache.kills !== p.kills) {
    hudCache.kills = p.kills;
    const el = $('killsNum');
    if (el) el.textContent = p.kills + '/' + MAP.totalEnemies;
  }
  const t = fmtTime(state.elapsed);
  if (hudCache.time !== t) {
    hudCache.time = t;
    const el = $('timeNum');
    if (el) el.textContent = t;
  }
  const remaining = Math.max(0, MAP.totalEnemies - p.kills);
  const objKey = state.exitUnlocked ? 'open' : ('locked:' + remaining);
  if (hudCache.objective !== objKey) {
    hudCache.objective = objKey;
    const el = $('objective');
    if (el) {
      el.textContent = state.exitUnlocked
        ? '目标：封印已解除，踏入翠绿传送门逃出生天！'
        : ('目标：消灭所有骷髅守卫（剩余 ' + remaining + '），解除出口封印');
      el.classList.toggle('done', state.exitUnlocked);
    }
  }
}

/* ============================================================
   状态机：界面切换 / 开始 / 暂停 / 继续 / 重开 / 结算
   ============================================================ */
const SCREEN_IDS = { title: 'titleScreen', paused: 'pauseScreen', dead: 'deathScreen', victory: 'victoryScreen' };

function setMode(mode) {
  state.mode = mode;
  stageEl.dataset.mode = mode;
  for (const key in SCREEN_IDS) {
    const el = $(SCREEN_IDS[key]);
    if (el) el.classList.toggle('hidden', key !== mode);
  }
  const hudEl = $('hud');
  if (hudEl) hudEl.classList.toggle('hidden', mode === 'title');
  if (mode !== 'playing') input.clearKeys();
  const ae = document.activeElement;
  if (ae && ae !== document.body && typeof ae.blur === 'function' && mode !== 'title') {
    try { ae.blur(); } catch (err) { /* 忽略 */ }
  }
}

function fillPauseStats() {
  const p = state.player;
  const s = $('pScore'); if (s) s.textContent = padScore(p.score);
  const k = $('pKills'); if (k) k.textContent = p.kills + '/' + MAP.totalEnemies;
  const t = $('pTime'); if (t) t.textContent = fmtTime(state.elapsed);
}

function fillResultScreens(mode) {
  const p = state.player;
  if (mode === 'dead') {
    const s = $('dScore'); if (s) s.textContent = padScore(p.score);
    const k = $('dKills'); if (k) k.textContent = p.kills + '/' + MAP.totalEnemies;
    const t = $('dTime'); if (t) t.textContent = fmtTime(state.elapsed);
  } else if (mode === 'victory') {
    const acc = p.shots > 0 ? Math.round(p.hits / p.shots * 100) : 0;
    const s = $('vScore'); if (s) s.textContent = padScore(p.score);
    const k = $('vKills'); if (k) k.textContent = p.kills + '/' + MAP.totalEnemies;
    const t = $('vTime'); if (t) t.textContent = fmtTime(state.elapsed);
    const a = $('vAcc'); if (a) a.textContent = acc + '%';
    const h = $('vHp'); if (h) h.textContent = String(Math.round(p.health));
    const b = $('vBonus'); if (b) b.textContent = '+' + state.victoryBonus;
    const best = $('vBest'); if (best) best.classList.toggle('hidden', !state.newBest);
  }
}

function recordBest() {
  if (state.player.score > state.best) {
    state.best = state.player.score;
    state.newBest = true;
    saveBest(state.best);
    updateTitleBest();
  } else {
    state.newBest = false;
  }
}

function triggerDeath() {
  if (state.mode !== 'playing') return;
  state.player.health = 0;
  audio.play('death');
  recordBest();
  endRun('dead');
  updateHud();
}

function triggerVictory() {
  if (state.mode !== 'playing') return;
  const p = state.player;
  state.victoryBonus = Math.round(p.health * 3 + Math.max(0, 300 - Math.floor(state.elapsed) * 2));
  p.score += state.victoryBonus;
  audio.play('victory');
  recordBest();
  endRun('victory');
  updateHud();
}

function resetRun() {
  const p = state.player;
  p.x = MAP.start.x;
  p.y = MAP.start.y;
  p.angle = MAP.startAngle;
  p.health = p.maxHealth;
  p.ammo = START_AMMO;
  p.score = 0;
  p.kills = 0;
  p.shots = 0;
  p.hits = 0;
  p.moving = false;
  p.bobPhase = 0;
  p.bobAmount = 0;
  p.horizonOffset = 0;
  p.lastStepIdx = 0;
  state.elapsed = 0;
  state.exitUnlocked = false;
  state.hurtT = 0;
  state.shakeT = 0;
  state.flash = 0;
  state.dryCooldown = 0;
  state.gateHintT = 0;
  state.victoryBonus = 0;
  state.newBest = false;
  state.toastLog = [];
  input.reset();
  weapon.reset();
  resetRunEntities();
  updateFlashDom();
  const box = $('toasts');
  if (box) box.innerHTML = '';
  /* 使 HUD 缓存失效，强制重写全部数值 */
  hudCache.hp = -1; hudCache.hpCls = '?'; hudCache.ammo = -1; hudCache.ammoMax = -1;
  hudCache.score = -1; hudCache.kills = -1; hudCache.time = '?'; hudCache.objective = '?'; hudCache.ammoWarn = '?';
}

function startGame(opts) {
  opts = opts || {};
  resetRun();
  setMode('playing');
  updateHud();
  minimap.render(state.player, { exitUnlocked: state.exitUnlocked });
  audio.ensure();
  if (opts.lock !== false) input.requestLock();
}

function pauseGame() {
  if (state.mode !== 'playing') return;
  fillPauseStats();
  setMode('paused');
  input.reset();
  input.releaseLock();
}

function resumeGame(opts) {
  if (state.mode !== 'paused') return;
  input.reset();
  setMode('playing');
  updateHud();
  audio.ensure();
  if (!opts || opts.lock !== false) input.requestLock();
}

function endRun(mode) {
  fillResultScreens(mode);
  setMode(mode);
  input.releaseLock();
  input.reset();
}

/* ============================================================
   音效开关 / 全屏
   ============================================================ */
function toggleMute() {
  const muted = audio.toggleMute();
  const btn = $('btnMute');
  if (btn) {
    btn.textContent = muted ? '♪ 音效 关' : '♪ 音效 开';
    btn.classList.toggle('off', muted);
  }
  return muted;
}

function toggleFullscreen() {
  try {
    if (!document.fullscreenElement) {
      if (stageEl.requestFullscreen) {
        const ret = stageEl.requestFullscreen();
        if (ret && typeof ret.catch === 'function') ret.catch(function () { /* 忽略 */ });
      }
    } else if (document.exitFullscreen) {
      const ret = document.exitFullscreen();
      if (ret && typeof ret.catch === 'function') ret.catch(function () { /* 忽略 */ });
    }
  } catch (err) { /* 忽略全屏失败 */ }
}

/* ============================================================
   输入接线
   ============================================================ */
input.mouseLookEnabled = function () { return state.mode === 'playing'; };
input.onLockLost = function () { if (state.mode === 'playing') pauseGame(); };
/* 切换标签页 / 最小化时自动暂停，避免玩家在后台被守卫围攻 */
document.addEventListener('visibilitychange', function () {
  if (document.hidden && state.mode === 'playing') pauseGame();
});
/* 全屏按钮文案与浏览器全屏状态保持同步 */
document.addEventListener('fullscreenchange', function () {
  const btn = $('btnFull');
  if (btn) btn.textContent = document.fullscreenElement ? '⛶ 退出全屏' : '⛶ 全屏';
});
input.onCanvasPress = function () {
  if (state.mode === 'playing' && !input.pointerLocked) input.requestLock();
};
input.onAction = function (code, down) {
  if (!down) return;
  if (code === 'Escape') {
    if (state.mode === 'playing') pauseGame();
    else if (state.mode === 'paused' && performance.now() - input.lastLockLostAt > 280) resumeGame();
  } else if (code === 'KeyR') {
    if (state.mode === 'paused' || state.mode === 'dead' || state.mode === 'victory') startGame();
  } else if (code === 'KeyM') {
    toggleMute();
  } else if (code === 'KeyF') {
    toggleFullscreen();
  }
};

$('btnStart').addEventListener('click', function () { audio.ensure(); audio.play('uiClick'); startGame(); });
$('btnResume').addEventListener('click', function () { audio.ensure(); audio.play('uiClick'); resumeGame(); });
$('btnRestartPause').addEventListener('click', function () { audio.ensure(); audio.play('uiClick'); startGame(); });
$('btnRetry').addEventListener('click', function () { audio.ensure(); audio.play('uiClick'); startGame(); });
$('btnAgain').addEventListener('click', function () { audio.ensure(); audio.play('uiClick'); startGame(); });
$('btnMute').addEventListener('click', function () { audio.ensure(); toggleMute(); });
$('btnFull').addEventListener('click', function () { toggleFullscreen(); });

/* ============================================================
   渲染：精灵通道 + 武器叠加层
   ============================================================ */
renderer.overlayPass = function (r, cam, opts) {
  if (state.mode === 'title') return;
  if (opts && opts.noOverlay) return;
  weapon.draw(r.ctx, cam, opts);
};

/* ============================================================
   主循环
   ============================================================ */
let frozen = false;
let lastTs = 0;
let fpsFrames = 0, fpsTime = 0, fpsValue = 60;
const perf = { frames: 0 };

function titleCamera() {
  /* 标题界面：在出生点缓慢左右扫视，让地牢纵深与雾效作为动态背景 */
  const sweep = Math.sin(state.time * 0.42) * 0.2;
  return { x: MAP.start.x, y: MAP.start.y, angle: MAP.startAngle + sweep, horizonOffset: 0 };
}

function currentCamera() {
  if (state.mode === 'title') return titleCamera();
  return {
    x: state.player.x, y: state.player.y, angle: state.player.angle,
    horizonOffset: state.player.horizonOffset || 0,
  };
}

function renderNow(opts) {
  const o = Object.assign({
    exitUnlocked: state.exitUnlocked,
    sprites: state.mode === 'title' ? [] : collectSprites(),
    shakeY: shakeOffsetY(),
  }, opts || {});
  renderer.render(currentCamera(), o);
}

function update(dt) {
  if (state.mode === 'playing') {
    state.elapsed += dt;
    if (state.dryCooldown > 0) state.dryCooldown = Math.max(0, state.dryCooldown - dt);
    updatePlayer(dt);
    handleFiring();
    updateEntities(dt);
    weapon.update(dt, state.player);
    if (state.shakeT > 0) state.shakeT = Math.max(0, state.shakeT - dt);
    if (state.hurtT > 0) state.hurtT = Math.max(0, state.hurtT - dt);
    if (state.flash > 0) {
      state.flash = Math.max(0, state.flash - dt * 1.9);
      updateFlashDom();
    }
  }
  if (state.mode !== 'title') {
    updateHud();
    minimap.render(state.player, { exitUnlocked: state.exitUnlocked });
  }
}

function frame(ts) {
  requestAnimationFrame(frame);
  if (frozen) { lastTs = 0; return; }
  if (!lastTs) lastTs = ts;
  let dt = (ts - lastTs) / 1000;
  lastTs = ts;
  if (dt > 0.1) dt = 0.1;
  if (dt < 0) dt = 0;

  state.time += dt;
  update(dt);
  renderNow();
  perf.frames++;

  fpsFrames++;
  fpsTime += dt;
  if (fpsTime >= 0.5) {
    fpsValue = fpsFrames / fpsTime;
    fpsFrames = 0;
    fpsTime = 0;
    const el = $('fps');
    if (el) el.textContent = Math.round(fpsValue) + ' FPS';
  }
}

function measureFps(ms) {
  ms = Math.max(200, ms || 1000);
  return new Promise(function (resolve) {
    const t0 = performance.now();
    let n = 0, sumRender = 0;
    function tick() {
      n++;
      sumRender += renderer.lastRenderMs;
      const el = performance.now() - t0;
      if (el < ms) requestAnimationFrame(tick);
      else resolve({
        frames: n,
        elapsedMs: +el.toFixed(1),
        fps: +(n * 1000 / el).toFixed(1),
        avgRenderMs: +(sumRender / n).toFixed(3),
      });
    }
    requestAnimationFrame(tick);
  });
}

function snapshot() {
  const p = state.player;
  return {
    mode: state.mode, x: p.x, y: p.y, angle: p.angle,
    health: p.health, ammo: p.ammo, maxAmmo: p.maxAmmo,
    score: p.score, kills: p.kills, shots: p.shots, hits: p.hits,
    elapsed: state.elapsed, exitUnlocked: state.exitUnlocked,
    moving: p.moving, horizonOffset: p.horizonOffset,
    pointerLocked: input.pointerLocked,
    hurtT: state.hurtT, shakeT: state.shakeT, flash: state.flash,
    best: state.best, newBest: state.newBest, victoryBonus: state.victoryBonus,
    weapon: {
      cooldown: +weapon.cooldown.toFixed(4), flashTimer: +weapon.flashTimer.toFixed(4),
      recoil: +weapon.recoil.toFixed(3), bobX: +weapon.bobX.toFixed(2), bobY: +weapon.bobY.toFixed(2),
      shots: weapon.shotsFired,
    },
  };
}

updateTitleBest();
setMode('title');
requestAnimationFrame(frame);

/* ============================================================
   全局调试 / 自动化测试接口
   ============================================================ */
window.RayDungeon = {
  version: 'phase3',
  config: {
    W, H, TEX_SIZE, FOV_PLANE,
    FOV_DEG: +(2 * Math.atan(FOV_PLANE) * 180 / Math.PI).toFixed(2),
    FACE_SHADES: FACE_SHADES.slice(),
    FOG_START, FOG_END, FOG_COLOR: [FOG_R, FOG_G, FOG_B],
    FLOOR_SHADE, CEIL_SHADE,
    PLAYER_CFG: Object.assign({}, PLAYER_CFG),
    START_AMMO,
    ENTITY_CFG: Object.assign({}, ENTITY_CFG),
    WEAPON: { cooldownMax: weapon.cooldownMax, flashDur: weapon.flashDur, width: weapon.canvas.width, height: weapon.canvas.height },
  },
  map: MAP,
  textures,
  sprites,
  renderer,
  state,
  input,
  minimap,
  weapon,
  audio,
  world,
  actions: {
    start(opts) { startGame(Object.assign({ lock: false }, opts || {})); },
    pause() { pauseGame(); },
    resume(opts) { resumeGame(Object.assign({ lock: false }, opts || {})); },
  },
  debug: {
    freeze(v) { frozen = !!v; },
    isFrozen() { return frozen; },
    renderAt(x, y, angle, opts) {
      const o = Object.assign({ exitUnlocked: state.exitUnlocked }, opts || {});
      renderer.render({ x, y, angle, horizonOffset: 0 }, o);
      return { renderMs: +renderer.lastRenderMs.toFixed(3), sprites: renderer.lastSprites.slice() };
    },
    renderNow(opts) { renderNow(opts); return { sprites: renderer.lastSprites.slice() }; },
    raycast(x, y, rdx, rdy) { return castRay(MAP, x, y, rdx, rdy); },
    frameColumns() { return renderer.columnsSnapshot(); },
    getPixel(x, y) { return renderer.getPixel(x, y); },
    getZBuffer() { return renderer.getZBuffer(); },
    frameHash() {
      const b = renderer.buf;
      let h = 2166136261;
      for (let i = 0; i < b.length; i++) { h ^= b[i]; h = Math.imul(h, 16777619); }
      return h >>> 0;
    },
    textureStats(key) { return textureStats(textures.byKey[key]); },
    textureStatsAll() { return textures.all.map(textureStats); },
    measureFps(ms) { return measureFps(ms); },
    fps() { return fpsValue; },
    snapshot() { return snapshot(); },
    tick(dt, n) {
      dt = dt === undefined ? 1 / 60 : dt;
      n = n === undefined ? 1 : n;
      for (let i = 0; i < n; i++) update(dt);
      return snapshot();
    },
    setPlayer(x, y, angle) {
      const p = state.player;
      p.x = x; p.y = y;
      if (angle !== undefined) p.angle = wrapAngle(angle);
      p.moving = false;
      p.bobPhase = 0; p.bobAmount = 0; p.horizonOffset = 0; p.lastStepIdx = 0;
      return snapshot();
    },
    simulateLockLost() { return input.simulateLockLost(); },
    renderMinimap() {
      minimap.render(state.player, { exitUnlocked: state.exitUnlocked });
      return minimap.fovInfo();
    },
    minimapPixel(px, py) { return minimap.pixelAt(px, py); },
    minimapInfo() { return minimap.fovInfo(); },
    circleHitsWall(x, y, r) { return circleHitsWall(MAP, x, y, r === undefined ? PLAYER_CFG.radius : r); },
    entities() { return entitiesSnapshot(); },
    collectSprites() { return collectSprites(); },
    placeEnemy(index, x, y, opts) {
      const e = world.enemies[index];
      if (!e) return null;
      e.x = x; e.y = y;
      e.state = 'idle'; e.aggro = false; e.attackT = 0; e.attackHit = false;
      e.cooldown = 0; e.hurtT = 0; e.deadT = 0; e.stuckT = 0; e.animT = 0;
      if (opts) {
        if (opts.hp !== undefined) e.hp = opts.hp;
        if (opts.state) e.state = opts.state;
        if (opts.aggro !== undefined) e.aggro = !!opts.aggro;
        if (opts.cooldown !== undefined) e.cooldown = opts.cooldown;
      }
      return entitiesSnapshot().enemies[index];
    },
    hitscan() {
      const r = fireHitscan();
      return { hit: r.hit, killed: r.killed, enemyId: r.enemy ? r.enemy.id : null, along: +(r.along || 0).toFixed(3), wallDist: +r.wallDist.toFixed(3) };
    },
    flowAt(x, y) {
      const cx = Math.floor(x), cy = Math.floor(y);
      if (cx < 0 || cy < 0 || cx >= MAP.width || cy >= MAP.height) return -1;
      return world.flow[cy * MAP.width + cx];
    },
    killAll() {
      for (let i = 0; i < world.enemies.length; i++) {
        const e = world.enemies[i];
        if (e.state !== 'dead') killEnemy(e);
      }
      updateHud();
      return entitiesSnapshot();
    },
    setHealth(v) { state.player.health = clamp(v, 0, state.player.maxHealth); updateHud(); return state.player.health; },
    setAmmo(v) { state.player.ammo = clamp(v, 0, state.player.maxAmmo); updateHud(); return state.player.ammo; },
    setExitUnlocked(v) { state.exitUnlocked = !!v; updateHud(); return state.exitUnlocked; },
    audioStats() {
      return {
        supported: audio.supported, hasCtx: !!audio.ctx,
        ctxState: audio.ctx ? audio.ctx.state : null,
        muted: audio.muted, played: Object.assign({}, audio.played),
        events: audio.events.slice(), mutedSkips: audio.mutedSkips, errors: audio.errors,
      };
    },
    toastLog() { return state.toastLog.slice(); },
    lastSprites() { return renderer.lastSprites.slice(); },
    resetBest() { state.best = 0; state.newBest = false; saveBest(0); updateTitleBest(); return state.best; },
    weaponDump() {
      return { cooldown: weapon.cooldown, recoil: weapon.recoil, flashTimer: weapon.flashTimer, shotsFired: weapon.shotsFired, muzzle: weapon.muzzleScreen };
    },
  },
};