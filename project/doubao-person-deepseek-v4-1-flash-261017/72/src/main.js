// 《网络安全攻防战》动态路由塔防 —— 主入口：应用状态机、输入、主循环、演示与视频导出
import { createGame } from './sim.js';
import { Renderer } from './renderer.js';
import { Overlay } from './overlay.js';
import { UI } from './ui.js';
import { AudioEngine } from './audio.js';
import { DEMOS, DemoRunner } from './demos.js';
import { buildPreview, towerPreview, aimAngleFromScreen } from './preview.js';
import { TOWER_DEFS, ITEM_DEFS, TOWER_LIST, ITEM_LIST, WAVES, ENEMY_DEFS } from './content.js';
import { MAP_DEFS } from './data.js';

const MAP_IDS = MAP_DEFS.map((m) => m.id);

function makeView() {
  return {
    hoverCell: null,
    preview: null,
    selectedTowerId: null,
    selectedEnemyId: null,
    hoverTowerId: null,
    hoverEnemyId: null,
    mouse: { x: -9999, y: -9999 },
    tooltip: null,
    cursor: null,
    ripples: [],
    attract: false,
    vignetteFocus: null,
  };
}

// 主菜单/关卡选择/图鉴背景的实时演示布局：[类型, x, y, 朝向]
const ATTRACT_SETUP = {
  'map-1': [
    ['interceptor', 4, 3, 2.15],
    ['interceptor', 8, 3, -1.95],
    ['sandbox', 5, 4, 0],
    ['repair', 6, 3, 0],
    ['gatekeeper', 7, 5, 0],
    ['honeypot', 5, 5, 0],
  ],
  'map-2': [
    ['interceptor', 4, 1, 2.0],
    ['sandbox', 4, 3, 0],
    ['interceptor', 10, 2, 2.45],
    ['repair', 11, 2, 0],
    ['gatekeeper', 7, 3, 0],
    ['honeypot', 3, 6, 0],
  ],
  'map-3': [
    ['sandbox', 7, 7, 0],
    ['interceptor', 6, 7, -Math.PI / 2],
    ['interceptor', 8, 7, -Math.PI / 2],
    ['repair', 9, 7, 0],
    ['interceptor', 9, 0, Math.PI / 2],
    ['gatekeeper', 4, 6, 0],
    ['honeypot', 10, 6, 0],
  ],
};
const ATTRACT_POOL = {
  'map-1': ['worm', 'worm', 'flood', 'trojan', 'ransomware', 'hotspot', 'worm', 'packer'],
  'map-2': ['worm', 'flood', 'hotspot', 'trojan', 'flood', 'ransomware', 'worm', 'packer'],
  'map-3': ['worm', 'trojan', 'flood', 'ransomware', 'worm', 'packer', 'hotspot', 'flood'],
};

function tryPlace(g, type, x, y, angle = 0) {
  const cell = y * g.cols + x;
  if (cell < 0 || cell >= g.cols * g.rows) return null;
  const pre = g.previewPlaceTower(type, cell, angle);
  if (!pre.ok) return null;
  const res = g.placeTower(type, cell, { angle });
  return res.ok ? res.tower : null;
}

class App {
  constructor() {
    this.glCanvas = document.getElementById('gl');
    this.overlayCanvas = document.getElementById('overlay');
    this.stage = document.getElementById('stage');
    this.appEl = document.getElementById('app');
    this.renderer = new Renderer(this.glCanvas, this.overlayCanvas);
    this.overlay = new Overlay(this.overlayCanvas);
    this.audio = new AudioEngine();
    this.ui = new UI(this);

    this.mode = 'menu'; // menu | levels | codex | battle | demo | export
    this.prevMode = 'menu';
    this.game = null;
    this.mapId = null;
    this.speed = 1;
    this.paused = false;
    this.dnd = null;
    this.dragCandidate = null;
    this.camDrag = null;
    this.selectedTile = null;
    this.acc = 0;
    this.endedShown = false;
    this.endTimer = 0;
    this.lastTs = 0;
    this.exportRun = null;
    this.demoRun = null;
    this.codexReturn = 'menu';
    this._pausedBeforeCodex = false;
    this.settingsReturn = 'menu';
    this.uiZoom = 1;
    this.w = 1280;
    this.h = 720;

    this._mouse = { x: -9999, y: -9999 };
    this.view = makeView();
    this.view.mouse = this._mouse;

    this.attract = {
      mapId: 'map-1', game: null, view: null, timer: 0, spawnTimer: 0.5,
      rotateTimer: 0, cycle: 0, baseDist: 28, orbitSpeed: 0.05, active: false,
    };
    this._tickerT = 0;

    this._onResize = this.onResize.bind(this);
    this._onPointerMove = this.onPointerMove.bind(this);
    this._onPointerUp = this.onPointerUp.bind(this);
    this._onKeyDown = this.onKeyDown.bind(this);
    this._loop = this.loop.bind(this);
  }

  // ------------------------------------------------------------------ 启动/尺寸
  start() {
    this.resize();
    window.addEventListener('resize', this._onResize);
    this.attachInput();
    this.mode = 'menu';
    this.ui.showMenu();
    this.audio.setTheme('menu', false);
    this.setAttractMap('map-1', true);
    this.lastTs = 0;
    requestAnimationFrame(this._loop);
  }

  resize() {
    const w = Math.max(320, window.innerWidth);
    const h = Math.max(240, window.innerHeight);
    this.w = w; this.h = h;
    // 2K/4K 屏幕：界面（HUD、菜单等 DOM）等比放大，渲染镜头边距同步放大，保持与 1080p 一致的构图比例
    const k = Math.max(1, Math.min(w / 1920, h / 1080));
    this.uiZoom = k;
    document.documentElement.style.setProperty('--ui-zoom', String(k));
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (w * dpr > 3840) dpr = 3840 / w;
    if (h * dpr > 2160) dpr = Math.min(dpr, 2160 / h);
    dpr = Math.max(0.5, dpr);
    this.renderer.resize(w, h, dpr);
    this.applyMargins();
  }

  applyMargins() {
    const k = this.uiZoom || 1;
    if (k <= 1.001) return;
    const w = this.renderer.width, h = this.renderer.height;
    const margins = {
      top: Math.min(82, h * 0.095) * k,
      bottom: Math.min(116, h * 0.14) * k,
      side: Math.min(26, w * 0.025) * k,
    };
    this.renderer.camera.resize(w, h, margins);
  }

  onResize() {
    this.resize();
    if (this.mode === 'menu' || this.mode === 'levels' || this.mode === 'codex') {
      if (this.attract.game) {
        const cam = this.renderer.camera;
        const g = this.attract.game;
        cam.resetView(g.cols, g.rows, true, 0.55);
        this.attract.baseDist = cam.dist * 0.95;
      }
    }
  }

  // ------------------------------------------------------------------ 主循环
  loop(ts) {
    requestAnimationFrame(this._loop);
    if (this.mode === 'export') { this.lastTs = ts; return; }
    if (!this.lastTs) this.lastTs = ts;
    const dt = Math.min(0.1, Math.max(0, (ts - this.lastTs) / 1000));
    this.lastTs = ts;
    if (this.mode === 'demo') {
      if (this.demoRun) this.demoRun.update(dt);
      return;
    }
    if (this.mode === 'battle') { this.battleUpdate(dt); return; }
    this.attractUpdate(dt);
  }

  // ------------------------------------------------------------------ 背景演示（菜单/关卡/图鉴）
  setAttractMap(mapId, force = false) {
    const att = this.attract;
    if (!MAP_IDS.includes(mapId)) mapId = MAP_IDS[0];
    if (!force && att.mapId === mapId && att.game) return;
    att.mapId = mapId;
    att.cycle = 0; att.timer = 0; att.spawnTimer = 0.5; att.rotateTimer = 0;
    att.orbitSpeed = this.mode === 'levels' ? 0.026 : 0.05;
    const g = createGame(mapId, { seed: 777, intermission: 0 });
    g.state.resources.compute = 999999;
    g.state.resources.intel = 999999;
    // 固定一个不会自动清完的“进行中”波次，由主循环手工投放敌群
    g.state.waveState = 'wave';
    g.state.waveIndex = 0;
    g.state.nextWave = 1;
    g.state.waveDef = WAVES[mapId][0];
    const ent0 = g.map.entrances[0].entranceId;
    g.state.spawnPlan = [{ t: 1e9, entrance: ent0, type: 'worm', groupSeq: 0 }];
    g.state.spawnCursor = 0;
    g.state.waveTime = 0;
    for (const [type, x, y, angle] of ATTRACTSAFE(mapId)) tryPlace(g, type, x, y, angle || 0);
    att.game = g;
    att.view = makeView();
    att.view.attract = true;
    this.renderer.setScene(g);
    const cam = this.renderer.camera;
    cam.resetView(g.cols, g.rows, true, 0.55);
    att.baseDist = cam.dist * 0.95;
    cam.yaw = -0.2; cam.pitch = 0.92; cam.dist = att.baseDist;
    this.renderer.time = 0;
    this.renderer.draw(g, 0.016, att.view);
    this.overlay.draw(g, att.view, this.renderer);
    if (this.mode === 'menu') this.ui.updateMenuTicker(g);
  }

  attractUpdate(dt) {
    const att = this.attract;
    const g = att.game;
    if (!g) return;
    att.timer += dt;
    if (this.mode === 'menu') {
      att.rotateTimer += dt;
      if (att.rotateTimer > 26) {
        const idx = MAP_IDS.indexOf(att.mapId);
        this.setAttractMap(MAP_IDS[(idx + 1) % MAP_IDS.length]);
        return;
      }
    }
    att.spawnTimer -= dt;
    if (att.spawnTimer <= 0) {
      att.spawnTimer = 1.05 + 0.3 * Math.sin(att.timer * 0.6);
      if (g.state.enemies.length < 30) {
        const pool = ATTRACT_POOL[att.mapId] || ATTRACT_POOL['map-1'];
        const ents = g.map.entrances;
        const cycle = att.cycle++;
        const ent = ents[(cycle + Math.floor(cycle / 4)) % ents.length].entranceId;
        const type = pool[cycle % pool.length];
        if (cycle > 0 && cycle % 14 === 0 && !g.state.enemies.some((e) => e.def.flags.boss)) {
          const bid = g.map.def.boss;
          const bd = ENEMY_DEFS[bid];
          if (bd) g.spawnEnemy(bid, ent, { hp: bd.hp * 0.3 });
        } else if (type === 'trojan') {
          g.spawnEnemy('trojan', ent, { revealed: cycle % 3 === 0 });
        } else {
          g.spawnEnemy(type, ent, {});
        }
      }
    }
    g.state.resources.compute = 999999;
    g.state.resources.intel = 999999;
    g.step(dt);
    const ev = g.drainEvents();
    if (ev.length) this.renderer.onEvents(ev, g);
    g.state.integrity = 1e6;
    if (g.state.phase !== 'playing') { this.setAttractMap(att.mapId, true); return; }
    const cam = this.renderer.camera;
    cam.anim = null;
    cam.target[0] = 0; cam.target[1] = 0.1; cam.target[2] = 0.35;
    cam.pitch = 0.92 + 0.035 * Math.sin(att.timer * 0.11);
    cam.yaw = -0.2 + Math.sin(att.timer * att.orbitSpeed) * 0.55;
    cam.dist = att.baseDist;
    att.view.mouse = { x: -9999, y: -9999 };
    att.view.ripples = [];
    this.renderer.draw(g, dt, att.view);
    this.overlay.draw(g, att.view, this.renderer);
    this._tickerT -= dt;
    if (this.mode === 'menu' && this._tickerT <= 0) { this.ui.updateMenuTicker(g); this._tickerT = 0.4; }
  }

  // ------------------------------------------------------------------ 战斗循环
  battleUpdate(dt) {
    const g = this.game;
    if (!g) return;
    const modal = this.ui.modalOpen;
    const running = !this.paused && !modal && g.state.phase === 'playing';
    if (running) {
      this.acc += dt * this.speed;
      const evAll = [];
      let guard = 0;
      while (this.acc > 1e-6 && guard++ < 36) {
        const sub = Math.min(1 / 60, this.acc);
        g.step(sub);
        this.acc -= sub;
        const ev = g.drainEvents();
        if (ev.length) evAll.push(...ev);
        if (g.state.phase !== 'playing') { this.acc = 0; break; }
      }
      if (evAll.length) this.handleEvents(evAll);
    } else if (!this.paused && modal && g.state.phase !== 'playing') {
      // 结算弹窗展示中
    }
    if (g.state.phase !== 'playing' && !this.endedShown && !this.paused) {
      this.endTimer += dt;
      if (this.endTimer > 0.9) {
        this.endedShown = true;
        this.setDndState(null);
        this.ui.closeForecast();
        this.ui.closeSelection();
        this.selectedTile = null; this.view.selectedTowerId = null; this.view.selectedEnemyId = null;
        const s = g.state.stats;
        if (g.state.phase === 'won') this.ui.recordBest(g.mapId, Math.round(Math.max(0, g.state.integrity)), s.wavesCleared);
        this.ui.openModal(this.ui.reportHTML(g), 'report', { wide: true });
      }
    }
    this.updateBattleView();
    const rdt = (this.paused || modal) ? 0 : dt;
    this.renderer.draw(g, rdt, this.view);
    this.overlay.draw(g, this.view, this.renderer);
  }

  updateBattleView() {
    const g = this.game, view = this.view, ui = this.ui;
    if (!g) return;
    const mouse = this._mouse;
    view.mouse = mouse;
    // 选择状态同步
    if (ui.sel) {
      if (ui.sel.type === 'tower' && view.selectedTowerId !== ui.sel.id) ui.closeSelection();
      else if (ui.sel.type === 'enemy' && view.selectedEnemyId !== ui.sel.id) ui.closeSelection();
    }
    if (!ui.sel && this.selectedTile == null) { view.selectedTowerId = null; view.selectedEnemyId = null; }

    const block = this.ui.modalOpen || this.paused || g.state.phase !== 'playing' || this.endedShown;
    let hoverCell = null, hoverTowerId = null, hoverEnemyId = null;
    if (!block && mouse.x >= 0 && mouse.x <= this.w && mouse.y >= 0 && mouse.y <= this.h) {
      hoverCell = this.renderer.pickCell(mouse.x, mouse.y);
      const t = hoverCell != null ? g.towerAtCell(hoverCell) : null;
      if (t) hoverTowerId = t.id;
      if (this.dnd && this.dnd.kind === 'item' && this.dnd.id === 'restore') {
        const near = this.pickTowerNear(mouse.x, mouse.y, 48);
        if (near) hoverTowerId = near.id;
      }
      if (!t) {
        const e = this.pickEnemyNear(mouse.x, mouse.y, 28);
        if (e) hoverEnemyId = e.id;
      }
    }
    view.hoverCell = hoverCell;
    view.hoverTowerId = hoverTowerId;
    view.hoverEnemyId = hoverEnemyId;

    // 预览
    if (this.dnd && !block) {
      const prevCell = this.dnd.cell;
      if (this.dnd.kind === 'tower' || (this.dnd.kind === 'item' && this.dnd.id !== 'restore')) {
        // cell 已在 pointermove 中更新
      }
      if (this.dnd.kind === 'item' && this.dnd.id === 'restore') {
        const t = hoverTowerId != null ? g.towerById(hoverTowerId) : null;
        this.dnd.cell = t ? t.cell : null;
      }
      view.preview = buildPreview(g, this.dnd, { hoverTowerId });
      if (this.dnd.kind === 'item' && this.dnd.id === 'restore' && this.dnd.cell == null) {
        view.preview = { ok: false, warn: true, cell: null, label: '', changedRoutes: [], guide: null };
      }
    } else if (view.selectedTowerId != null && !block) {
      const t = g.towerById(view.selectedTowerId);
      view.preview = t && !t.removed ? towerPreview(t, g) : null;
      if (view.preview) view.preview.cell = null; // 选中范围只显示范围，不画预览提示标签
    } else {
      view.preview = null;
    }

    ui.updateHUD(g, this);
    ui.updateCards(g, this.dnd);
    ui.refreshSelection(g);
    if (!ui.sel && this.selectedTile == null) { view.selectedTowerId = null; view.selectedEnemyId = null; }
  }

  handleEvents(events) {
    if (!this.game) return;
    this.renderer.onEvents(events, this.game);
    if (this.mode === 'battle') {
      this.audio.onEvents(events, this.game);
      this.ui.onEvents(events, this.game);
    }
  }

  flushEvents() {
    if (!this.game) return;
    const ev = this.game.drainEvents();
    if (ev.length) this.handleEvents(ev);
  }

  // ------------------------------------------------------------------ 画面拾取
  pickEnemyNear(sx, sy, maxD) {
    const g = this.game;
    if (!g) return null;
    let best = null, bestD = maxD;
    for (const e of g.state.enemies) {
      if (e.dead || e.leaked) continue;
      if (g._isStealthed(e)) continue;
      const y = e.def.flags.flying ? 2.6 : (e.isBoss ? 1.5 : 0.85);
      const p = this.renderer.projectGrid(e.pos.x, e.pos.y, y);
      if (!p.ok) continue;
      const r = e.isBoss ? maxD + 18 : maxD;
      const d = Math.hypot(p.x - sx, p.y - sy);
      if (d < r && d < bestD + (e.isBoss ? 18 : 0)) { bestD = d; best = e; }
    }
    return best;
  }

  pickTowerNear(sx, sy, maxD = 46) {
    const g = this.game;
    if (!g) return null;
    const cols = g.cols;
    let best = null, bestD = maxD;
    for (const t of g.state.towers) {
      if (t.removed) continue;
      const p = this.renderer.projectGrid(t.cell % cols, Math.floor(t.cell / cols), 0.95);
      if (!p.ok) continue;
      const d = Math.hypot(p.x - sx, p.y - sy);
      if (d < bestD) { bestD = d; best = t; }
    }
    return best;
  }

  // ------------------------------------------------------------------ 选择
  selectTower(tower) {
    if (!tower || tower.removed) return;
    this.selectedTile = null;
    this.view.selectedTowerId = tower.id;
    this.view.selectedEnemyId = null;
    this.ui.selectTower(tower, this.game);
  }

  selectEnemy(e) {
    if (!e) return;
    this.selectedTile = null;
    this.view.selectedEnemyId = e.id;
    this.view.selectedTowerId = null;
    this.ui.selectEnemy(e, this.game);
  }

  selectTile(cell) {
    this.selectedTile = cell;
    this.view.selectedTowerId = null;
    this.view.selectedEnemyId = null;
    this.ui.selectTile(cell, this.game);
  }

  clearSelection() {
    this.selectedTile = null;
    this.view.selectedTowerId = null;
    this.view.selectedEnemyId = null;
    this.ui.closeSelection();
  }

  // ------------------------------------------------------------------ 输入
  attachInput() {
    const unlock = () => this.unlockAudio();
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('keydown', unlock, true);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('keydown', this._onKeyDown);

    this.stage.addEventListener('pointerdown', (e) => this.onStagePointerDown(e));
    this.stage.addEventListener('contextmenu', (e) => { if (this.mode === 'battle' || this.mode === 'demo') e.preventDefault(); });
    this.stage.addEventListener('auxclick', (e) => { if (e.button === 1) e.preventDefault(); });
    window.addEventListener('mousedown', (e) => {
      if (e.button === 1 && (this.mode === 'battle' || this.mode === 'demo')) {
        if (this.ui.modalOpen) return;
        e.preventDefault();
      }
    }, { passive: false });
    this.stage.addEventListener('wheel', (e) => {
      if (this.mode !== 'battle' || this.paused || this.ui.modalOpen) return;
      e.preventDefault();
      this.renderer.camera.zoom(e.deltaY);
    }, { passive: false });
  }

  unlockAudio() {
    if (this.audio.unlocked) return;
    this.audio.unlock();
    if (!this.audio.ok) return;
    if (this.mode === 'battle') this.audio.setTheme(this.mapId, true);
    else if (this.mode === 'demo' && this.demoRun) this.audio.setTheme(this.demoRun.def.mapId, true);
    else this.audio.setTheme('menu', false);
  }

  mouseFromEvent(e) {
    const r = this.stage.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  onStagePointerDown(e) {
    if (this.mode !== 'battle' || !this.game) return;
    if (e.button === 1) {
      if (this.ui.modalOpen) return;
      e.preventDefault();
      this.camDrag = { x: e.clientX, y: e.clientY, pan: e.shiftKey };
      document.body.classList.add('panning');
      return;
    }
    if (e.button === 2) {
      if (this.dnd) { e.preventDefault(); this.cancelDnd(); }
      return;
    }
    if (e.button !== 0) return;
    const m = this.mouseFromEvent(e);
    this._mouse.x = m.x; this._mouse.y = m.y;
    if (this.paused || this.ui.modalOpen || this.endedShown || this.game.state.phase !== 'playing') return;
    if (this.dnd) {
      this.dnd.cell = this.renderer.pickCell(m.x, m.y);
      if (this.dnd.kind === 'tower' && this.dnd.id === 'interceptor' && this.dnd.cell != null) {
        this.dnd.angle = aimAngleFromScreen(this.game, this.dnd.cell, m.x, m.y, this.renderer.camera);
      }
      this.tryCommitDnd(false);
      return;
    }
    this.handleStageClick(m.x, m.y);
  }

  handleStageClick(x, y) {
    const g = this.game;
    if (!g) return;
    this.addRipple(x, y);
    const e = this.pickEnemyNear(x, y, 28);
    if (e) { this.selectEnemy(e); this.playUiSfx('click'); return; }
    const cell = this.renderer.pickCell(x, y);
    if (cell != null) {
      const t = g.towerAtCell(cell);
      if (t) { this.selectTower(t); this.playUiSfx('click'); return; }
      this.selectTile(cell);
      this.playUiSfx('click');
      return;
    }
    this.clearSelection();
  }

  addRipple(x, y) {
    const born = this.renderer.time;
    this.view.ripples.push({ x, y, born });
    if (this.view.ripples.length > 8) this.view.ripples.shift();
  }

  onPointerMove(e) {
    if (this.camDrag) {
      const dx = e.clientX - this.camDrag.x, dy = e.clientY - this.camDrag.y;
      this.camDrag.x = e.clientX; this.camDrag.y = e.clientY;
      const cam = this.renderer.camera;
      if (this.camDrag.pan || e.shiftKey) cam.pan(dx, dy); else cam.orbit(dx, dy);
      return;
    }
    if (this.mode !== 'battle' || !this.game) {
      // 演示/导出不跟踪真实鼠标
      if (this.mode === 'battle') { const m = this.mouseFromEvent(e); this._mouse.x = m.x; this._mouse.y = m.y; }
      return;
    }
    const m = this.mouseFromEvent(e);
    this._mouse.x = m.x; this._mouse.y = m.y;
    const dc = this.dragCandidate;
    if (dc && !dc.moved && !this.dnd && Math.hypot(e.clientX - dc.startX, e.clientY - dc.startY) > 6) {
      dc.moved = true;
      this.beginDnd(dc.kind, dc.id, true);
    }
    if (this.dnd && !this.paused && !this.ui.modalOpen) {
      if (this.dnd.phase === 'aim') {
        if (this.dnd.cell != null) {
          this.dnd.angle = aimAngleFromScreen(this.game, this.dnd.cell, m.x, m.y, this.renderer.camera);
        }
      } else {
        const cell = this.renderer.pickCell(m.x, m.y);
        this.dnd.cell = cell;
        if (this.dnd.kind === 'tower' && this.dnd.id === 'interceptor' && cell != null) {
          this.dnd.angle = aimAngleFromScreen(this.game, cell, m.x, m.y, this.renderer.camera);
        }
      }
    }
  }

  onPointerUp(e) {
    if (this.camDrag) {
      this.camDrag = null;
      document.body.classList.remove('panning');
      return;
    }
    const dc = this.dragCandidate;
    if (!dc) return;
    if (e.button !== 0) return;
    this.dragCandidate = null;
    if (this.mode !== 'battle' || !this.game) return;
    if (this.paused || this.ui.modalOpen) { this.setDndState(null); return; }
    if (!dc.moved) {
      // 点击卡片 → 进入“点击部署”待命状态（再次点击同一卡片取消）
      if (this.dnd && this.dnd.kind === dc.kind && this.dnd.id === dc.id && this.dnd.phase !== 'drag') {
        this.cancelDnd();
        return;
      }
      this.armDnd(dc.kind, dc.id);
      return;
    }
    const dnd = this.dnd;
    if (!dnd) return;
    dnd.fromDrag = true;
    if (dnd.kind === 'tower' && dnd.id === 'interceptor' && dnd.phase === 'aim') {
      // 松手后保持瞄准状态，等待左键确认或右键/Esc 取消
      return;
    }
    const m = this.mouseFromEvent(e);
    this._mouse.x = m.x; this._mouse.y = m.y;
    if (dnd.phase !== 'aim') dnd.cell = this.renderer.pickCell(m.x, m.y);
    if (dnd.cell == null) { this.cancelDnd(); return; }
    this.tryCommitDnd(true);
  }

  // ------------------------------------------------------------------ 部署/道具
  setDndState(d) {
    this.dnd = d;
    document.body.classList.toggle('armed', !!d);
    document.body.classList.toggle('aiming', !!(d && d.phase === 'aim'));
  }

  beginDnd(kind, id, fromDrag) {
    if (!this.game || this.mode !== 'battle') return;
    if (kind === 'item') {
      const cd = this.game.getItemCooldown(id);
      if (cd > 0) {
        this.ui.showToast(`${ITEM_DEFS[id]?.name || '道具'}冷却中（${Math.ceil(cd)} 秒）`, 'warn');
        this.playUiSfx('error');
        this.dragCandidate = null;
        return;
      }
    }
    const d = { kind, id, phase: 'drag', cell: null, angle: 0, fromDrag: !!fromDrag };
    const cell = this.renderer.pickCell(this._mouse.x, this._mouse.y);
    if (cell != null) {
      d.cell = cell;
      if (kind === 'tower' && id === 'interceptor') d.angle = aimAngleFromScreen(this.game, cell, this._mouse.x, this._mouse.y, this.renderer.camera);
    }
    this.setDndState(d);
    this.ui.hideCardTooltip();
    this.playUiSfx('hover');
  }

  armDnd(kind, id) {
    if (!this.game || this.mode !== 'battle') return;
    if (kind === 'item') {
      const cd = this.game.getItemCooldown(id);
      if (cd > 0) {
        this.ui.showToast(`${ITEM_DEFS[id]?.name || '道具'}冷却中（${Math.ceil(cd)} 秒）`, 'warn');
        this.playUiSfx('error');
        return;
      }
    }
    const d = { kind, id, phase: 'armed', cell: null, angle: 0, fromDrag: false };
    this.setDndState(d);
    this.ui.hideCardTooltip();
    this.view.preview = null;
    this.playUiSfx('click');
  }

  onCardHotkey(kind, id) {
    if (!this.game || this.mode !== 'battle' || this.paused || this.ui.modalOpen || this.endedShown) return;
    if (this.dnd && this.dnd.kind === kind && this.dnd.id === id) { this.cancelDnd(); return; }
    this.armDnd(kind, id);
  }

  cancelDnd(silent = false) {
    if (!this.dnd) {
      document.body.classList.remove('armed', 'aiming');
      return;
    }
    this.setDndState(null);
    this.view.preview = null;
    if (!silent) this.playUiSfx('back');
  }

  tryCommitDnd(fromDrag) {
    const g = this.game, dnd = this.dnd;
    if (!g || !dnd) return;
    if (dnd.cell == null) { if (fromDrag) this.cancelDnd(); return; }
    if (dnd.kind === 'tower') {
      const def = TOWER_DEFS[dnd.id];
      const pre = g.previewPlaceTower(dnd.id, dnd.cell, dnd.angle || 0);
      if (!pre.ok) {
        this.ui.showToast(pre.reason || '无法部署', /资源不足/.test(pre.reason || '') ? 'warn' : 'error');
        this.playUiSfx('error');
        if (fromDrag) this.cancelDnd(true);
        return;
      }
      if (dnd.id === 'interceptor' && dnd.phase !== 'aim') {
        dnd.phase = 'aim';
        dnd.cell = pre.cell != null ? pre.cell : dnd.cell;
        document.body.classList.add('aiming');
        this.playUiSfx('click');
        return;
      }
      this.doPlaceTower(dnd.id, dnd.cell, dnd.angle || 0);
    } else {
      this.tryUseItem(dnd.id, dnd.cell, fromDrag);
    }
  }

  confirmAim() {
    const g = this.game, dnd = this.dnd;
    if (!g || !dnd || dnd.kind !== 'tower' || dnd.id !== 'interceptor' || dnd.phase !== 'aim' || dnd.cell == null) return;
    this.doPlaceTower(dnd.id, dnd.cell, dnd.angle || 0);
  }

  doPlaceTower(type, cell, angle) {
    const g = this.game;
    const res = g.placeTower(type, cell, { angle });
    if (!res.ok) {
      this.ui.showToast(res.reason || '无法部署', /资源不足/.test(res.reason || '') ? 'warn' : 'error');
      this.playUiSfx('error');
      return false;
    }
    this.setDndState(null);
    this.view.preview = null;
    this.flushEvents();
    if (res.tower) this.selectTower(res.tower);
    return true;
  }

  tryUseItem(id, cell, fromDrag) {
    const g = this.game;
    let target = null;
    if (id === 'restore') {
      const near = this.pickTowerNear(this._mouse.x, this._mouse.y, 52);
      const tower = near || (cell != null ? g.towerAtCell(cell) : null);
      if (!tower) {
        this.ui.showToast('备份还原：请把卡片拖到一座己方塔上（或点击塔面板中的还原按钮）', 'warn');
        this.playUiSfx('error');
        if (fromDrag) this.cancelDnd(true);
        return false;
      }
      target = { towerId: tower.id };
    } else {
      if (cell == null) { if (fromDrag) this.cancelDnd(); return false; }
      target = { cell };
    }
    const res = g.useItem(id, target);
    if (!res.ok) {
      const reason = res.reason || '无法投放';
      this.ui.showToast(reason, /资源不足|冷却/.test(reason) ? 'warn' : 'error');
      this.playUiSfx('error');
      if (fromDrag) this.cancelDnd(true);
      return false;
    }
    this.setDndState(null);
    this.view.preview = null;
    this.flushEvents();
    return true;
  }

  onCardPointerDown(kind, id, e) {
    if (this.mode !== 'battle' || !this.game) return;
    if (this.paused || this.ui.modalOpen || this.endedShown) return;
    if (e.button !== 0) return;
    if (kind === 'item') {
      const cd = this.game.getItemCooldown(id);
      if (cd > 0) {
        this.ui.showToast(`${ITEM_DEFS[id]?.name || '道具'}冷却中（${Math.ceil(cd)} 秒）`, 'warn');
        this.playUiSfx('error');
        return;
      }
    }
    e.preventDefault();
    this.dragCandidate = { kind, id, startX: e.clientX, startY: e.clientY, moved: false };
    this.ui.hideCardTooltip();
  }

  // ------------------------------------------------------------------ 面板/卡片动作
  onPanelAction(act, data) {
    if (this.mode !== 'battle' || !this.game) return;
    const g = this.game;
    if (act === 'close') { this.clearSelection(); this.playUiSfx('back'); return; }
    if (act === 'skill') {
      const id = this.view.selectedTowerId;
      if (id == null) return;
      const res = g.activateSkill(id);
      if (!res || !res.ok) {
        this.ui.showToast((res && res.reason) || '无法释放技能', 'warn');
        this.playUiSfx('error');
        return;
      }
      this.flushEvents();
      this.ui.refreshSelection(g);
      return;
    }
    if (act === 'upgrade') {
      const id = this.view.selectedTowerId;
      if (id == null) return;
      const branch = data && data.branch ? data.branch : null;
      const res = g.upgradeTower(id, branch);
      if (!res || !res.ok) {
        this.ui.showToast((res && res.reason) || '无法升级', /资源不足/.test((res && res.reason) || '') ? 'warn' : 'error');
        this.playUiSfx('error');
        return;
      }
      this.flushEvents();
      this.ui.refreshSelection(g);
      return;
    }
    if (act === 'sell') {
      const id = this.view.selectedTowerId;
      if (id == null) return;
      const pre = g.previewSellTower(id);
      const res = g.sellTower(id);
      if (!res || !res.ok) {
        this.ui.showToast((res && res.reason) || '无法撤下', 'warn');
        this.playUiSfx('error');
        return;
      }
      this.clearSelection();
      this.flushEvents();
      const refund = res.refund != null ? res.refund : (pre.refund || 0);
      this.ui.showToast(`已撤下防线塔，返还 ${refund} 算力`, 'info');
      return;
    }
    if (act === 'restore') {
      const tid = Number(data && data.tower);
      if (!Number.isFinite(tid)) return;
      const res = g.useItem('restore', { towerId: tid });
      if (!res || !res.ok) {
        this.ui.showToast((res && res.reason) || '无法还原', 'warn');
        this.playUiSfx('error');
        return;
      }
      this.flushEvents();
      this.ui.refreshSelection(g);
    }
  }

  onWaveButton() {
    const g = this.game;
    if (!g || this.mode !== 'battle' || this.paused || this.ui.modalOpen || this.endedShown) return;
    const st = g.state;
    if (st.phase !== 'playing') return;
    if (st.waveState === 'ready' || st.waveState === 'intermission') {
      const ok = g.startNextWave();
      if (!ok) { this.ui.showToast('无法开始下一波', 'warn'); return; }
      this.playUiSfx('click');
      this.flushEvents();
      this.ui.updateHUD(g, this);
    }
  }

  toggleForecast() {
    const g = this.game;
    if (!g || this.mode !== 'battle' || this.endedShown || this.ui.modalOpen) return;
    this.ui.toggleForecast(g);
    this.playUiSfx('click');
  }

  // ------------------------------------------------------------------ 速度/暂停/菜单动作
  setSpeed(n) {
    if (this.mode !== 'battle') return;
    if (n !== 1 && n !== 2 && n !== 3) return;
    this.speed = n;
    this.playUiSfx('click');
  }

  openPauseMenu() {
    const g = this.game;
    if (!g || this.mode !== 'battle' || this.endedShown || g.state.phase !== 'playing') return;
    this.setDndState(null);
    this.paused = true;
    this.ui.hideCardTooltip();
    this.ui.openModal(this.ui.openPauseHTML(g, this), 'pause');
    this.playUiSfx('click');
  }

  resumeFromPause() {
    if (this.ui.modalKind === 'pause' || this.ui.modalKind === 'settings') this.ui.closeModal();
    this.paused = false;
    this.acc = 0;
    this.playUiSfx('click');
  }

  togglePause() {
    if (this.mode !== 'battle' || !this.game) return;
    if (this.ui.modalKind === 'pause') { this.resumeFromPause(); return; }
    if (this.ui.modalOpen) return;
    if (this.paused) { this.resumeFromPause(); return; }
    if (this.endedShown) return;
    this.openPauseMenu();
  }

  resetCamera() {
    const g = this.game;
    if (!g || this.mode !== 'battle') return;
    this.renderer.camera.resetView(g.cols, g.rows, false, 0.55);
    this.playUiSfx('click');
  }

  handleEscape() {
    const ui = this.ui;
    if (ui.modalOpen) {
      if (ui.modalKind === 'pause') this.resumeFromPause();
      else if (ui.modalKind === 'settings') this.closeSettings();
      return;
    }
    if (this.dnd) { this.cancelDnd(); return; }
    if (ui.sel || this.selectedTile != null) { this.clearSelection(); this.playUiSfx('back'); return; }
    if (ui.forecastOpen) { ui.closeForecast(); this.playUiSfx('back'); return; }
    if (!this.endedShown && this.game && this.game.state.phase === 'playing') this.openPauseMenu();
  }

  restartBattle() {
    const mapId = this.mapId || MAP_IDS[0];
    this.ui.closeModal();
    this.paused = false;
    this.acc = 0;
    this.startBattle(mapId);
  }

  startBattle(mapId) {
    if (!MAP_IDS.includes(mapId)) mapId = MAP_IDS[0];
    this.unlockAudio();
    this.ui.closeModal();
    this.setDndState(null);
    this.dragCandidate = null; this.camDrag = null;
    this.clearSelection();
    this.ui.closeForecast();
    this.game = createGame(mapId);
    this.mapId = mapId;
    this.renderer.setScene(this.game);
    this.renderer.time = 0;
    this.renderer.particles.length = 0;
    this.renderer.floaters.length = 0;
    this.renderer.hurtFlash = 0;
    this.renderer.bossIntro = null;
    this.renderer.views.enemies.clear();
    this.renderer.views.towers.clear();
    this.renderer.views.nodes.clear();
    this.speed = 1;
    this.paused = false;
    this.acc = 0;
    this.endedShown = false;
    this.endTimer = 0;
    this.selectedTile = null;
    this.view = makeView();
    this.view.mouse = this._mouse;
    this.mode = 'battle';
    this.ui.showBattle(this.game);
    this.audio.setTheme(mapId, true);
    this.ui.updateHUD(this.game, this);
    this.ui.updateCards(this.game, null);
    this.lastTs = 0;
  }

  exitToLevels() {
    this.ui.closeModal();
    this.paused = false; this.endedShown = false; this.acc = 0;
    this.setDndState(null); this.dragCandidate = null; this.camDrag = null;
    this.clearSelection();
    this.ui.closeForecast();
    this.mode = 'levels';
    this.game = null; this.demoRun = null;
    this.ui.showLevels();
    this.setAttractMap(this.attract.mapId || 'map-1');
    this.audio.setTheme('menu', false);
    this.lastTs = 0;
  }

  exitToMenu() {
    this.ui.closeModal();
    this.paused = false; this.endedShown = false; this.acc = 0;
    this.setDndState(null); this.dragCandidate = null; this.camDrag = null;
    this.clearSelection();
    this.ui.closeForecast();
    this.mode = 'menu';
    this.game = null; this.demoRun = null;
    this.ui.showMenu();
    this.setAttractMap('map-1', true);
    this.audio.setTheme('menu', false);
    this.lastTs = 0;
  }

  openLevels() {
    this.unlockAudio();
    this.mode = 'levels';
    this.ui.showLevels();
    this.setAttractMap('map-1', true);
    this.audio.setTheme('menu', false);
  }

  onLevelHover(mapId) {
    if (this.mode !== 'levels') return;
    if (!MAP_IDS.includes(mapId)) return;
    if (this.attract.mapId !== mapId) {
      this.attract.orbitSpeed = 0.026;
      this.setAttractMap(mapId);
    }
  }

  // ------------------------------------------------------------------ 图鉴/设置/静音
  openCodex(tab, from) {
    this.unlockAudio();
    this.codexReturn = from || 'menu';
    if (this.codexReturn === 'battle' || this.codexReturn === 'pause') {
      this._pausedBeforeCodex = this.codexReturn === 'pause' ? true : this.paused;
      this.paused = true;
      this.setDndState(null);
      if (this.codexReturn === 'pause') this.ui.closeModal();
    }
    this.mode = 'codex';
    this.ui.showCodexScreen(tab || 'towers');
    this.audio.setTheme('menu', false);
  }

  closeCodex() {
    if (this.mode !== 'codex') return;
    const back = this.codexReturn || 'menu';
    this.playUiSfx('back');
    if (back === 'menu') {
      this.mode = 'menu';
      this.ui.showMenu();
      this.audio.setTheme('menu', false);
      this.lastTs = 0;
      return;
    }
    if (!this.game) { this.exitToMenu(); return; }
    this.mode = 'battle';
    this.ui.showBattle(this.game);
    this.audio.setTheme(this.mapId, true);
    if (back === 'pause') {
      this.paused = true;
      this.ui.openModal(this.ui.openPauseHTML(this.game, this), 'pause');
    } else {
      this.paused = this._pausedBeforeCodex || this.endedShown;
    }
    this.lastTs = 0;
  }

  openSettings(from) {
    this.unlockAudio();
    this.settingsReturn = from || 'menu';
    this.ui.openModal(this.ui.settingsHTML(this.audio, this.settingsReturn), 'settings');
  }

  closeSettings() {
    this.playUiSfx('back');
    if (this.settingsReturn === 'pause' && this.game) {
      this.ui.openModal(this.ui.openPauseHTML(this.game, this), 'pause');
    } else {
      this.ui.closeModal();
    }
  }

  toggleMute() {
    this.unlockAudio();
    this.audio.setMuted(!this.audio.muted);
    this.ui.setMuteState(this.audio.muted);
    this.ui.syncSettingsModal(this.audio);
    if (!this.audio.muted) this.playUiSfx('click');
  }

  setVolume(kind, v) {
    if (!['master', 'music', 'sfx'].includes(kind)) return;
    const val = Math.max(0, Math.min(1, Number(v)));
    this.audio.setVolume(kind, val);
    const lab = document.querySelector(`[data-volval="${kind}"]`);
    if (lab) lab.textContent = `${Math.round(val * 100)}%`;
  }

  modalAction(act, data) {
    if (act === 'resume') { this.resumeFromPause(); return; }
    if (act === 'restart' || act === 'retry') { this.restartBattle(); return; }
    if (act === 'levels') { this.exitToLevels(); return; }
    if (act === 'menu') { this.exitToMenu(); return; }
    if (act === 'open-codex') { this.openCodex((data && data.tab) || 'towers', 'pause'); return; }
    if (act === 'open-settings') { this.openSettings('pause'); return; }
    if (act === 'close-settings') { this.closeSettings(); return; }
    if (act === 'toggle-mute') { this.toggleMute(); return; }
  }

  playUiSfx(name) {
    if (this.mode === 'demo' || this.mode === 'export') return;
    if (!this.audio || !this.audio.ok) return;
    if (name === 'hover') this.audio.sfx('hover', { vol: 0.45 });
    else if (name === 'click') this.audio.sfx('click', { vol: 0.85 });
    else if (name === 'back') this.audio.sfx('back', { vol: 0.8 });
    else this.audio.sfx(name);
  }

  // ------------------------------------------------------------------ 键盘
  onKeyDown(e) {
    this.unlockAudio();
    const tgt = e.target;
    const tag = (tgt && tgt.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
      if (e.key === 'Escape') tgt.blur();
      return;
    }
    const key = e.key;
    if (this.mode === 'demo') {
      if (key === 'Escape') { e.preventDefault(); this.exitDemo(); }
      return;
    }
    if (this.mode === 'export') return;
    if (this.mode === 'battle') {
      if (e.repeat) { if (key === ' ' || key === 'p' || key === 'P') e.preventDefault(); return; }
      if (key === 'Escape') { e.preventDefault(); this.handleEscape(); return; }
      if (key === ' ' || key === 'p' || key === 'P') {
        e.preventDefault();
        if (this.ui.modalKind === 'pause') this.resumeFromPause();
        else if (this.ui.modalOpen) { /* 其它弹窗不响应 */ }
        else if (this.paused) this.resumeFromPause();
        else if (!this.endedShown && this.game && this.game.state.phase === 'playing') this.openPauseMenu();
        return;
      }
      if (key === '1' || key === '2' || key === '3') { this.setSpeed(Number(key)); return; }
      if (key === 'Home') { e.preventDefault(); this.resetCamera(); return; }
      if (this.ui.modalOpen || this.paused || this.endedShown) return;
      const k = key.length === 1 ? key.toLowerCase() : '';
      const hotT = ['q', 'w', 'e', 'r', 't', 'y'];
      const ti = hotT.indexOf(k);
      if (ti >= 0) { const def = TOWER_LIST[ti]; if (def) this.onCardHotkey('tower', def.id); return; }
      const hotI = ['z', 'x', 'c'];
      const ii = hotI.indexOf(k);
      if (ii >= 0) { const def = ITEM_LIST[ii]; if (def) this.onCardHotkey('item', def.id); return; }
      return;
    }
    if (this.mode === 'levels') {
      if (key === 'Escape') { e.preventDefault(); this.exitToMenu(); }
      return;
    }
    if (this.mode === 'codex') {
      if (key === 'Escape') { e.preventDefault(); this.closeCodex(); }
      return;
    }
    if (this.mode === 'menu') {
      if (this.ui.modalKind === 'settings') {
        if (key === 'Escape') { e.preventDefault(); this.closeSettings(); }
        return;
      }
      if (key === 'Enter') { e.preventDefault(); this.openLevels(); }
    }
  }

  // ------------------------------------------------------------------ 演示（实时播放）
  playDemo(id) {
    if (this.mode === 'export' || this.mode === 'demo') return;
    const def = DEMOS.find((d) => d.id === id) || DEMOS[0];
    if (!def) return;
    this.unlockAudio();
    this.ui.closeModal();
    this.setDndState(null);
    this.dragCandidate = null; this.camDrag = null;
    try { document.body.classList.remove('export-mode'); } catch (e) { /* ignore */ }
    this.demoRun = new DemoRunner(this, def, { exportMode: false });
    this.mode = 'demo';
    this.game = this.demoRun.game;
    this.demoRun.reset();
    this.audio.setTheme(def.mapId, true);
    this.lastTs = 0;
  }

  exitDemo() {
    if (this.mode !== 'demo') return;
    if (this.demoRun) { this.demoRun.teardown(); this.demoRun = null; }
    this.game = null;
    this.mode = 'menu';
    this.ui.exitDemo();
    this.ui.showMenu();
    this.audio.setTheme('menu', false);
    this.setAttractMap('map-1', true);
    this.lastTs = 0;
  }

  // ------------------------------------------------------------------ 视频导出（window.videoExport 后端）
  async beginExport(runId, opts = {}) {
    const def = DEMOS.find((d) => d.id === runId);
    if (!def) throw new Error(`未知的演示标识：${runId}`);
    const fps = Math.max(1, Math.min(60, Math.round(Number(opts.fps) || 30)));
    this.ui.closeModal();
    this.setDndState(null);
    this.dragCandidate = null; this.camDrag = null;
    this.demoRun = null;
    this.mode = 'export';
    // 导出模式：关闭所有 CSS 过渡/动画并清掉临时浮层，保证每帧截图与游戏时刻严格对应
    try { document.body.classList.add('export-mode'); } catch (e) { /* ignore */ }
    if (this.ui) {
      if (this.ui.hideCardTooltip) this.ui.hideCardTooltip();
      if (this.ui.closeSelection) this.ui.closeSelection();
      if (this.ui.closeForecast) this.ui.closeForecast();
      if (this.ui.toastRoot) this.ui.toastRoot.innerHTML = '';
    }
    const runner = new DemoRunner(this, def, { exportMode: true });
    this.demoRun = runner;
    this.game = runner.game;
    runner.reset();
    const frames = Math.max(1, Math.ceil(def.duration * fps - 1e-9));
    this.exportRun = { runId, fps, frames, runner, last: -1 };
    this.lastTs = 0;
    return { frames };
  }

  async exportFrame(i) {
    const ex = this.exportRun;
    if (!ex) throw new Error('请先调用 videoExport.begin(runId, { fps })');
    let idx = Math.floor(Number(i));
    if (!Number.isFinite(idx)) idx = 0;
    idx = Math.max(0, Math.min(ex.frames - 1, idx));
    if (idx <= ex.last) {
      // 要求回退或重复：从起始局面重建后推进到目标帧，保证确定性
      if (idx === ex.last) return { frame: idx, frames: ex.frames };
      ex.runner.reset();
      ex.last = -1;
      ex.runner.advanceFrame(0, ex.fps);
      ex.last = 0;
      if (idx === 0) return { frame: 0, frames: ex.frames };
    }
    for (let f = ex.last + 1; f <= idx; f++) {
      ex.runner.advanceFrame(f, ex.fps);
      ex.last = f;
    }
    return { frame: idx, frames: ex.frames };
  }

  endExport() {
    const had = !!this.exportRun;
    this.exportRun = null;
    try { document.body.classList.remove('export-mode'); } catch (e) { /* ignore */ }
    if (this.demoRun) { this.demoRun.teardown(); this.demoRun = null; }
    this.game = null;
    this.mode = 'menu';
    this.ui.exitDemo();
    this.ui.showMenu();
    this.audio.setTheme('menu', false);
    this.setAttractMap('map-1', true);
    this.lastTs = 0;
    return { ok: true, wasExporting: had };
  }
}

function ATTRACTSAFE(mapId) {
  return ATTRACT_SETUP[mapId] || ATTRACT_SETUP['map-1'];
}

function showBootError(err) {
  console.error(err);
  try {
    const el = document.getElementById('boot-error');
    if (el) {
      el.classList.remove('hidden');
      el.innerHTML = `<div class="boot-error-card"><h2>无法启动《网络安全攻防战》</h2><p>${String(err && err.message ? err.message : err)}</p><p class="boot-error-hint">请使用支持 WebGL2 的桌面版 Chrome / Edge，并通过本地 HTTP 服务器打开本项目根目录的 index.html。</p></div>`;
    }
  } catch (e) { /* ignore */ }
}

let app = null;
try {
  app = new App();
  app.start();
  window.__xiyu = { app };
  window.videoExport = {
    runs: DEMOS.map((d) => d.id),
    begin: (runId, opts) => app.beginExport(runId, opts),
    frame: (i) => app.exportFrame(i),
    end: () => app.endExport(),
  };
} catch (err) {
  showBootError(err);
}

export { app };