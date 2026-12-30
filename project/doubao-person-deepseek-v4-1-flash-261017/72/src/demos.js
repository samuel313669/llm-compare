// 实战演示：三段脚本化演示（实时播放）+ 确定性逐帧导出（window.videoExport 后端）
// 说明：演示脚本完全由时间触发（at / say / moveTo），逻辑推进固定 1/60 秒步进，
// 相机、光标、字幕全部是时间函数，因此同一 (runId, fps) 反复导出可得到完全一致的帧。
import { createGame } from './sim.js';
import { WAVES, TOWER_DEFS, ITEM_DEFS } from './content.js';
import { buildPreview, towerPreview } from './preview.js';

const STEP = 1 / 60;

function cellOf(g, gx, gy) {
  return gy * g.cols + gx;
}

function emptyView() {
  return {
    attract: false,
    preview: null,
    hoverCell: null,
    hoverTowerId: null,
    hoverEnemyId: null,
    selectedTowerId: null,
    selectedEnemyId: null,
    selectedTile: null,
    ripples: [],
    cursor: { x: 0, y: 0, down: false, label: null, dragText: null },
    mouse: { x: -9999, y: -9999 },
    tooltip: null,
    vignetteFocus: null,
  };
}

function placeAt(r, type, gx, gy, angle = 0) {
  const g = r.game;
  const cell = cellOf(g, gx, gy);
  const res = g.placeTower(type, cell, { angle });
  if (!res.ok) throw new Error(`[${r.def.id}] 预置 ${type} 失败 @(${gx},${gy})：${res.reason}`);
  return res.tower;
}

/** 把敌人直接放到当前路线的某一格上（沿路线继续行进），用于布置演示起始局面 */
function spawnOnCell(g, type, entranceId, cell, opts = {}) {
  const route = g.state.routes[entranceId];
  const path = route && route.path ? route.path : [];
  const qi = path.indexOf(cell);
  if (qi < 0) {
    const fallback = g.spawnEnemy(type, entranceId, opts);
    return fallback;
  }
  const c = g.xy(cell);
  const e = g.spawnEnemy(type, entranceId, { ...opts, pos: { x: c.x, y: c.y } });
  if (!e) return null;
  e.path = path.slice(qi);
  e.seg = 0;
  e.cell = e.path[0];
  e.nextCell = e.path[1] ?? e.cell;
  e.exitId = route.exitId;
  if (!opts.pos) {
    const jx = (g._rand() - 0.5) * 0.16;
    const jy = (g._rand() - 0.5) * 0.16;
    e.pos = { x: c.x + jx, y: c.y + jy };
  }
  e.remainingToExit = e.path.length - 1;
  return e;
}

export class DemoRunner {
  constructor(app, def, opts = {}) {
    this.app = app;
    this.def = def;
    this.exportMode = !!opts.exportMode;
    this.index = Math.max(0, DEMOS.indexOf(def));
    this.duration = def.duration;
    this.game = null;
    this.view = emptyView();
    this.time = 0;
    this.simTime = 0;
    this._triggers = [];
    this._trigPtr = 0;
    this._cursor = { x: 640, y: 360 };
    this._cursorKeys = [];
    this._downs = [];
    this._ripples = [];
    this._labels = [];
    this._lastFrame = 0;
    this._frameT = 0;
    this._finished = false;
    this.dnd = null;
    this.dragLabel = null;
    this._selTowerId = null;
    this._hoverTowerId = null;
    this._hoverEnemyId = null;
    this._vignette = null;
    this._subKey = null;
    this._extra = {};
  }

  // ------------------------------------------------------------------ 生命周期
  reset() {
    const app = this.app, def = this.def;
    const g = createGame(def.mapId, { seed: def.seed ?? 20261228 });
    this.game = g;
    app.game = g;
    app.mapId = def.mapId;

    const st = g.state;
    st.phase = 'playing';
    st.waveIndex = def.waveIndex ?? 0;
    st.nextWave = def.nextWave ?? ((def.waveIndex ?? 0) + 1);
    st.totalWaves = (WAVES[def.mapId] || []).length;
    st.waveDef = (WAVES[def.mapId] || [])[st.waveIndex] || null;
    st.waveState = 'wave';
    st.waveTime = 0;
    st.spawnPlan = [{ t: 1e9, type: 'worm', entranceId: 'A' }];
    st.spawnCursor = 0;
    st.intermission = 0;
    st.integrity = st.maxIntegrity || 100;

    // 渲染器 / 相机确定性复位
    const r = app.renderer;
    if (r) {
      r.setScene(g);
      r.time = 0;
      if (r.particles) r.particles.length = 0;
      if (r.floaters) r.floaters.length = 0;
      r.hurtFlash = 0;
      r.shake = 0;
      r.bossIntro = null;
      if (r.views) { r.views.enemies.clear(); r.views.towers.clear(); r.views.nodes.clear(); }
      if (r.camera) r.camera.resetView(g.cols, g.rows, true, 0.55);
    }

    this.time = 0;
    this.simTime = 0;
    this._frameT = 0;
    this._lastFrame = 0;
    this._triggers = [];
    this._trigPtr = 0;
    this._downs = [];
    this._ripples = [];
    this._labels = [];
    this._selTowerId = null;
    this._hoverTowerId = null;
    this._hoverEnemyId = null;
    this._vignette = null;
    this._subKey = null;
    this._finished = false;
    this.dnd = null;
    this.dragLabel = null;
    this._extra = {};
    this.view = emptyView();

    const w = app.w || 1280, h = app.h || 720;
    this._cursor = { x: w * 0.5, y: h * 0.56 };
    this._cursorKeys = [{ t: 0, x: this._cursor.x, y: this._cursor.y }];

    // 画面 UI
    const ui = app.ui;
    ui.showBattle(g);
    ui.enterDemo({ index: this.index + 1, total: DEMOS.length, title: def.title });
    ui.setDemoProgress(0);
    ui.setSubtitle(null);

    // 场景布置 + 脚本注册
    def.setup(this);
    def.script(this);
    this._triggers.sort((a, b) => a.t - b.t || a.seq - b.seq);

    // 布置阶段产生的事件交给渲染器建立视图（不弹提示）
    this._flushEvents(true);
    if (def.camera) def.camera(this, 'open');

    // t=0 触发 + 首帧
    this._runTriggers(0);
    this._renderFrame(0);
    this._syncUI();
  }

  teardown() {
    this._triggers = [];
    this.dnd = null;
    this.dragLabel = null;
    this._finished = true;
    if (this.app) {
      this.app.dnd = null;
    }
  }

  /** 实时播放：由主循环 rAF 每帧调用 */
  update(dt) {
    const g = this.game;
    if (!g || this._finished) return;
    const stepDt = Math.max(0, Math.min(0.1, dt || 0));
    this.time = Math.min(this.duration, this.time + stepDt);
    this._frameT = this.time;
    this._advanceTo(this.time);
    this._runTriggers(this.time);
    this._renderFrame(stepDt);
    this._syncUI();
    if (this.time >= this.duration - 1e-6) this._finished = true;
  }

  /** 导出模式：同步推进到 i/fps 并完整渲染第 i 帧（确定性） */
  advanceFrame(i, fps) {
    const g = this.game;
    if (!g) return;
    if (i <= this._lastFrame) return;
    const t = i / fps;
    this.time = Math.min(t, this.duration);
    this._frameT = this.time;
    this._advanceTo(this.time);
    this._runTriggers(this.time);
    this._renderFrame(1 / fps);
    this._syncUI();
    this._lastFrame = i;
  }

  // ------------------------------------------------------------------ 脚本 DSL
  at(t, fn) {
    this._triggers.push({ t, seq: this._triggers.length, fn });
  }

  say(t0, t1, text, tag = '解说') {
    const key = `${t0}|${text}`;
    this.at(t0, () => {
      this._subKey = key;
      this.app.ui.setSubtitle(text, tag);
    });
    this.at(t1, () => {
      if (this._subKey === key) {
        this._subKey = null;
        this.app.ui.setSubtitle(null, tag);
      }
    });
  }

  label(t0, t1, text) {
    this._labels.push({ t0, t1, text });
  }

  down(t0, t1) {
    this._downs.push({ t0, t1 });
  }

  /** 点击/按下：产生波纹并短暂按下光标（ref 在触发时刻解析） */
  press(t, ref, dur = 0.2) {
    this.at(t, () => {
      const p = this._resolveRef(ref);
      if (!p) return;
      this._downs.push({ t0: t, t1: t + dur });
      this._ripples.push({ x: p.x, y: p.y, t });
    });
  }

  moveTo(t0, t1, ref) {
    this.at(t0, () => {
      const p = this._cursorAt(t0);
      this._cursorKeys.push({ t: t0, x: p.x, y: p.y });
      this._cursorKeys.push({ t: t1, ref });
      this._cursorKeys.sort((a, b) => a.t - b.t);
    });
  }

  cam(t, opts) {
    this.at(t, () => {
      const r = this.app.renderer;
      const cam = r.camera;
      if (!cam || !cam.focusOn) return;
      const w = r.world(opts.gx, opts.gy, 0);
      cam.focusOn(w[0], w[2], opts.dist ?? 24, opts.dur ?? 1.0, opts.pitch ?? 0.98, opts.yaw ?? cam.yaw);
    });
  }

  vignette(t0, t1, gx, gy, radius = 240, alpha = 0.42) {
    this._vignette = { t0, t1, gx, gy, radius, alpha };
  }

  // ------------------------------------------------------------------ 场景动作
  towerById(type) {
    const g = this.game;
    return g.state.towers.find((t) => t.type === type && !t.removed) || null;
  }

  spawn(type, entranceId, opts = {}) {
    return this.game.spawnEnemy(type, entranceId, opts);
  }

  spawnOn(type, entranceId, gx, gy, opts = {}) {
    const g = this.game;
    return spawnOnCell(g, type, entranceId, cellOf(g, gx, gy), opts);
  }

  selectTower(tower) {
    if (!tower) return;
    this._selTowerId = tower.id;
    this.app.ui.selectTower(tower, this.game);
  }

  deselect() {
    this._selTowerId = null;
    this.app.ui.closeSelection();
  }

  /** 开始拖拽：塔卡 / 道具卡 */
  dragStart(t, kind, id) {
    this.at(t, () => {
      const g = this.game;
      let name = '';
      if (kind === 'tower') name = TOWER_DEFS[id]?.name || id;
      else if (kind === 'item') name = ITEM_DEFS[id]?.name || id;
      this.dnd = { kind, id, phase: kind === 'tower' ? 'drag' : 'select', cell: null, angle: 0 };
      this.dragLabel = `拖拽${kind === 'tower' ? '部署' : '投放'}：${name}`;
      this._selTowerId = null;
      this.app.ui.closeSelection();
      this._syncDndCell(this._frameT);
      void g;
    });
  }

  dragCancel() {
    this.dnd = null;
    this.dragLabel = null;
    this.app.dnd = null;
  }

  // ------------------------------------------------------------------ 内部：事件 / 步进
  _flushEvents(setupOnly = false) {
    const g = this.game;
    if (!g) return;
    const ev = g.drainEvents();
    if (!ev.length) return;
    const app = this.app;
    if (app.renderer && app.renderer.onEvents) app.renderer.onEvents(ev, g);
    if (!setupOnly) {
      if (!this.exportMode && app.audio && app.audio.onEvents) app.audio.onEvents(ev, g);
      if (app.ui && app.ui.onEvents) app.ui.onEvents(ev, g);
    }
  }

  _advanceTo(t) {
    const g = this.game;
    if (!g) return;
    while (this.simTime + STEP <= t + 1e-9) {
      if (g.state.phase !== 'playing') break;
      g.step(STEP);
      this.simTime += STEP;
      this._flushEvents(false);
    }
  }

  _runTriggers(t) {
    const list = this._triggers;
    while (this._trigPtr < list.length && list[this._trigPtr].t <= t + 1e-9) {
      const tr = list[this._trigPtr++];
      try {
        tr.fn();
      } catch (err) {
        console.error(`[demo ${this.def.id}] trigger@${tr.t} 失败:`, err);
      }
    }
  }

  // ------------------------------------------------------------------ 内部：光标 / 视图 / 渲染
  _resolveRef(ref) {
    if (!ref) return null;
    if (typeof ref.x === 'number' && typeof ref.y === 'number') return { x: ref.x, y: ref.y };
    if (ref.cell) {
      const r = this.app.renderer;
      const p = r && r.projectGrid ? r.projectGrid(ref.cell[0], ref.cell[1], ref.h ?? 0.2) : null;
      if (p && p.ok !== false) return { x: p.x, y: p.y };
      const w = this.app.w || 1280, h = this.app.h || 720;
      return { x: w * 0.5, y: h * 0.5 };
    }
    if (typeof document !== 'undefined') {
      if (ref.card) {
        const el = document.querySelector(`.card[data-kind="${ref.card[0]}"][data-id="${ref.card[1]}"]`);
        if (el) {
          const r = el.getBoundingClientRect();
          return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        }
      }
      if (ref.sel) {
        const el = document.querySelector(ref.sel);
        if (el) {
          const r = el.getBoundingClientRect();
          return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        }
      }
    }
    if (ref.fx != null && ref.fy != null) {
      const w = this.app.w || 1280, h = this.app.h || 720;
      return { x: w * ref.fx, y: h * ref.fy };
    }
    return null;
  }

  _cursorAt(t) {
    const keys = this._cursorKeys;
    if (!keys || !keys.length) return { ...this._cursor };
    let i = 0;
    while (i + 1 < keys.length && keys[i + 1].t <= t + 1e-9) i++;
    const a = keys[i];
    const pa = this._resolveRef(a.ref ?? a) || { x: this._cursor.x, y: this._cursor.y };
    if (i + 1 >= keys.length || t <= a.t + 1e-9) return pa;
    const b = keys[i + 1];
    const pb = this._resolveRef(b.ref ?? b) || pa;
    const span = Math.max(1e-6, b.t - a.t);
    const k = Math.max(0, Math.min(1, (t - a.t) / span));
    const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    return { x: pa.x + (pb.x - pa.x) * e, y: pa.y + (pb.y - pa.y) * e };
  }

  _syncCursor(t) {
    const p = this._cursorAt(t);
    const w = this.app.w || 1280, h = this.app.h || 720;
    this._cursor.x = Math.max(0, Math.min(w, p.x));
    this._cursor.y = Math.max(0, Math.min(h, p.y));
  }

  _cellAt(x, y) {
    const r = this.app.renderer;
    if (!r || !r.pickCell) return null;
    if (typeof document !== 'undefined' && document.elementFromPoint) {
      const el = document.elementFromPoint(x, y);
      if (el && el.closest && el.closest('#deploy-bar, #hud-top, #selection-panel, #wave-bar, #forecast-panel, #hud-wave-banner, #boss-alert, #demo-ui')) return null;
    }
    return r.pickCell(x, y);
  }

  _syncDndCell(t) {
    this._syncCursor(t);
    if (this.dnd) {
      this.dnd.cell = this._cellAt(this._cursor.x, this._cursor.y);
    }
  }

  _downActive(t) {
    for (const d of this._downs) if (t >= d.t0 - 1e-9 && t < d.t1 - 1e-9) return true;
    return false;
  }

  _dropTowerAtCursor() {
    const g = this.game;
    const d = this.dnd;
    if (!d || d.kind !== 'tower') return false;
    this._syncDndCell(this._frameT);
    const cell = d.cell;
    if (cell == null) return false;
    const pre = g.previewPlaceTower(d.id, cell, d.angle || 0);
    if (!pre.ok) return false;
    const res = g.placeTower(d.id, cell, { angle: d.angle || 0 });
    if (!res.ok) return false;
    this._flushEvents(false);
    this.dnd = null;
    this.dragLabel = null;
    this.app.dnd = null;
    if (res.tower) this.selectTower(res.tower);
    return true;
  }

  _dropItemAtCursor() {
    const g = this.game;
    const d = this.dnd;
    if (!d || d.kind !== 'item') return false;
    this._syncDndCell(this._frameT);
    const cell = d.cell;
    if (cell == null) return false;
    const res = g.useItem(d.id, { cell });
    if (!res.ok) return false;
    this._flushEvents(false);
    this.dnd = null;
    this.dragLabel = null;
    this.app.dnd = null;
    return true;
  }

  _buildView(nowT) {
    const app = this.app, g = this.game, view = this.view;
    const c = this._cursor;
    view.cursor.x = c.x;
    view.cursor.y = c.y;
    view.cursor.down = this._downActive(nowT);
    let label = null;
    for (const l of this._labels) {
      if (nowT >= l.t0 - 1e-9 && nowT < l.t1) { label = l.text; break; }
    }
    view.cursor.label = label;
    view.cursor.dragText = this.dnd ? this.dragLabel : null;
    view.mouse.x = c.x;
    view.mouse.y = c.y;

    if (this.dnd) this.dnd.cell = this._cellAt(c.x, c.y);

    let hoverCell = null;
    if (this.dnd) hoverCell = this.dnd.cell;
    else {
      const under = this._cellAt(c.x, c.y);
      if (under != null) hoverCell = under;
    }
    let hoverTowerId = null;
    if (hoverCell != null) {
      const t = g.towerAtCell(hoverCell);
      if (t) hoverTowerId = t.id;
    }
    view.hoverCell = hoverCell;
    view.hoverTowerId = this._hoverTowerId != null ? this._hoverTowerId : hoverTowerId;
    view.hoverEnemyId = this._hoverEnemyId;
    view.selectedTowerId = this._selTowerId;
    view.selectedEnemyId = null;
    view.selectedTile = null;

    if (this.dnd) {
      view.preview = buildPreview(g, this.dnd, { hoverTowerId: null });
    } else if (this._selTowerId != null) {
      const tw = g.towerById(this._selTowerId);
      view.preview = tw && !tw.removed ? towerPreview(tw, g) : null;
      if (view.preview) view.preview.cell = null;
    } else {
      view.preview = null;
    }

    // 点击波纹
    const nowR = app.renderer ? app.renderer.time : 0;
    view.ripples = [];
    for (const rp of this._ripples) {
      if (nowT >= rp.t - 1e-9 && nowT - rp.t < 0.55) {
        view.ripples.push({ x: rp.x, y: rp.y, born: this.exportMode ? rp.t : nowR });
      }
    }

    // 聚焦暗角
    let vf = null;
    const vg = this._vignette;
    if (vg && nowT >= vg.t0 && nowT < vg.t1 && app.renderer && app.renderer.projectGrid) {
      const p = app.renderer.projectGrid(vg.gx, vg.gy, 0.2);
      if (p && p.ok !== false) vf = { x: p.x, y: p.y, r: vg.radius, alpha: vg.alpha };
    }
    view.vignetteFocus = vf;
    view.tooltip = null;
  }

  _renderFrame(dt) {
    const app = this.app, g = this.game, view = this.view;
    const nowT = this.exportMode ? this._frameT : this.time;
    this._syncCursor(nowT);
    this._buildView(nowT);
    app.renderer.draw(g, dt, view);
    app.overlay.draw(g, view, app.renderer);
  }

  _syncUI() {
    const app = this.app, g = this.game, ui = app.ui;
    if (!g) return;
    app.speed = 1;
    app.paused = false;
    app.dnd = this.dnd;
    ui.updateHUD(g, app);
    ui.updateCards(g, this.dnd);
    ui.refreshSelection(g);
    ui.setDemoProgress(Math.max(0, Math.min(1, this.time / this.duration)));
  }
}

// ============================================================================
// 演示 1：分段内网 · 第 7 波 · 分段取舍
// ============================================================================
const DEMO_1 = {
  id: 'demo-1',
  title: '分段取舍',
  mapId: 'map-1',
  mapName: '分段内网',
  desc: '把网闸拖到西边界节点：预览改道、确认隔离，A 入口改走北侧 DMZ 互联，尚未过节点的蠕虫掉头。',
  duration: 17.0,
  waveIndex: 6,
  nextWave: 7,
  seed: 20261228,
  setup(r) {
    const g = r.game;
    g.state.resources.compute = 5000;
    g.state.resources.intel = 5000;
    placeAt(r, 'interceptor', 4, 3, 2.75);
    placeAt(r, 'sandbox', 5, 4, 0);
    placeAt(r, 'interceptor', 6, 4, -0.9);
    placeAt(r, 'repair', 4, 4, 0);
    placeAt(r, 'honeypot', 5, 5, 0);
    g.state.resources.compute = 268;
    g.state.resources.intel = 96;

    // 开场局面：A 口已有一小队蠕虫逼近西边界节点；办公网段里已有先头部队
    spawnOnCell(g, 'worm', 'A', cellOf(g, 1, 1));
    spawnOnCell(g, 'worm', 'A', cellOf(g, 2, 1));
    spawnOnCell(g, 'trojan', 'A', cellOf(g, 3, 2));
    spawnOnCell(g, 'flood', 'A', cellOf(g, 3, 3));
    spawnOnCell(g, 'flood', 'A', cellOf(g, 4, 5));
    // B 口（邮件网关）先头部队经 DMZ 互联节点南下
    spawnOnCell(g, 'packer', 'B', cellOf(g, 10, 1));
    spawnOnCell(g, 'trojan', 'B', cellOf(g, 9, 2));
    spawnOnCell(g, 'ransomware', 'B', cellOf(g, 8, 2));
    spawnOnCell(g, 'worm', 'B', cellOf(g, 12, 1));
  },
  script(r) {
    const d = r.duration;
    // ---------- 开场：全景 → 拉近西侧走廊
    r.say(0.15, 3.7, '第 7 波：A 入口（门户网站）主力正穿过西侧办公网段直扑核心数据库；西边界节点还没设防。', '态势');
    r.vignette(1.2, 6.6, 3.4, 2.6, 230, 0.4);
    r.cam(0.9, { gx: 5.0, gy: 3.4, dist: 29, dur: 1.8, pitch: 0.98, yaw: -0.2 });

    // ---------- 拖动网闸卡
    r.say(3.7, 6.5, '拖出「网闸」：只能部署在交换节点上，用 30 情报把节点从链路上摘掉，代价是周围路线重算。', '操作');
    r.moveTo(1.6, 3.25, { card: ['tower', 'gatekeeper'] });
    r.label(1.9, 3.45, '拿起网闸卡');
    r.down(3.35, 6.6);
    r.press(3.35, { card: ['tower', 'gatekeeper'] }, 0.22);
    r.dragStart(3.36, 'tower', 'gatekeeper');
    r.moveTo(3.5, 5.35, { cell: [3, 1] });
    r.label(3.6, 6.6, '拖到西边界节点 #1');

    // 预览停留观察
    r.say(5.55, 9.2, '预览确认：隔离 #1 后，A 入口改走北侧 DMZ 互联，与 B 在节点 #2 前汇流 —— 路线 14 → 16 格。', '取舍');
    r.cam(5.2, { gx: 4.4, gy: 2.0, dist: 25, dur: 1.2, pitch: 0.99, yaw: -0.2 });
    // ---------- 确认部署
    r.press(6.72, { cell: [3, 1] }, 0.2);
    r.at(6.72, () => { r._dropTowerAtCursor(); });

    // ---------- 掉头 + 新路线
    r.say(7.1, 10.6, '网闸占位：#1 被隔离，A 入口的路线立刻改写 —— 还没过节点的蠕虫掉头，改走北向新链路。', '解说');
    r.vignette(7.0, 10.6, 4.2, 1.2, 260, 0.36);
    r.cam(7.6, { gx: 4.6, gy: 2.6, dist: 23, dur: 1.2, pitch: 1.0, yaw: -0.22 });
    r.at(5.8, () => { r.spawn('worm', 'A'); });
    r.at(7.4, () => { r.spawn('worm', 'B'); });
    r.at(8.8, () => { r.spawn('packer', 'B'); });
    r.at(9.6, () => { r.spawnOn('flood', 'B', 11, 1); });
    r.at(10.4, () => { r.spawn('worm', 'A'); });

    // ---------- 办公网段交火
    r.say(10.7, 14.6, '已经深入办公网段的敌人继续冲向核心：沙箱照出伪装木马，两道拦截器交叉火力清掉漏网之鱼。', '解说');
    r.cam(10.5, { gx: 5.4, gy: 4.6, dist: 18.5, dur: 1.1, pitch: 1.02, yaw: -0.18 });
    r.vignette(10.8, 14.4, 5.6, 4.7, 200, 0.38);
    // 等网闸响应落定后，新一波压力从两路赶来
    r.at(11.0, () => { r.spawnOn('flood', 'A', 6, 0); });      // 北环新链路上的后续车队
    r.at(11.2, () => { r.spawnOn('worm', 'A', 2, 0); });
    r.at(12.0, () => { r.spawn('packer', 'B'); });
    r.at(12.8, () => { r.spawn('worm', 'B'); });
    r.at(13.2, () => { r.spawnOn('flood', 'A', 5, 0); });
    r.at(13.8, () => { r.spawnOn('worm', 'A', 3, 0); });
    r.at(14.6, () => { r.spawnOn('worm', 'A', 5, 0); });
    r.at(8.6, () => { r.spawn('hotspot', 'B'); });
    r.at(13.6, () => { r.spawn('hotspot', 'B'); });
    // 点击查看拦截器（选中塔展示面板与射界）
    r.moveTo(11.4, 12.15, { cell: [6, 4] });
    r.press(12.35, { cell: [6, 4] }, 0.18);
    r.at(12.36, () => { r.selectTower(r.game.towerAtCell(cellOf(r.game, 6, 4))); });

    // ---------- 收尾
    r.deselect();
    r.say(14.8, d - 0.5, '代价是路线从 14 格拉长到 16 格、还要守北侧新链路；换来的是把 A 主力从办公网段引开 —— 这就是分段取舍。', '小结');
    r.cam(14.9, { gx: 4.8, gy: 2.4, dist: 27, dur: 1.1, pitch: 0.97, yaw: -0.2 });
    r.at(15.4, () => { r.spawn('worm', 'A'); });
    r.say(d - 0.35, d + 5, '演示结束 · 点击右上角「退出演示」或按 Esc 返回主菜单', '提示');
  },
  camera(r, phase) {
    if (phase === 'open') { /* reset 已复位全景相机 */ }
  },
};

// ============================================================================
// 演示 2：骨干流域 · 第 11 波洪峰 · 旁路直通 + 协议降级
// ============================================================================
const DEMO_2 = {
  id: 'demo-2',
  title: '旁路直通',
  mapId: 'map-2',
  mapName: '骨干流域',
  desc: '洪泛团冲垮节点 #4 的网闸，B、C 路线瞬间切回旧专线旁路直通；同时对 A 走廊投放协议降级，让旧链路照出伪装木马。',
  duration: 19.0,
  waveIndex: 10,
  nextWave: 11,
  seed: 20261228,
  setup(r) {
    const g = r.game;
    g.state.resources.compute = 5000;
    g.state.resources.intel = 5000;
    placeAt(r, 'gatekeeper', 7, 3, 0); // 节点 #4 旧专线汇聚节点
    placeAt(r, 'interceptor', 4, 2, 2.356);
    placeAt(r, 'sandbox', 2, 6, 0);
    placeAt(r, 'repair', 2, 4, 0);
    placeAt(r, 'interceptor', 9, 5, Math.PI);
    placeAt(r, 'sandbox', 9, 4, 0);
    placeAt(r, 'repair', 10, 4, 0);
    g.state.resources.compute = 286;
    g.state.resources.intel = 72;
    // 网闸已经承受过冲击（压低当前耐久，展示节点压力）
    const gk = r.towerById('gatekeeper');
    if (gk) {
      gk.hp = 226;
      const ns = g.state.nodeStates.get(gk.cell);
      if (ns) ns.hp = 226;
    }

    // B 口先头部队：一台打包机沿北侧 DMZ 绕行后已进入南下走廊；A 口入口有零星扫描流量在节点 #1 后被清掉
    spawnOnCell(g, 'packer', 'B', cellOf(g, 3, 2));
    spawnOnCell(g, 'worm', 'A', cellOf(g, 1, 1));
  },
  script(r) {
    const d = r.duration;
    const T_DESTROY = 8.2; // 网闸被冲垮的目标时刻（通过起始耐久与洪泛团到场时刻标定）
    r.say(0.15, 4.2, '第 11 波洪峰：B、C 被网闸隔离在旧专线汇聚节点 #4，只能绕行北侧 DMZ 与分支专线，长途奔向数据中心 X。', '态势');
    r.vignette(0.9, 7.6, 7.0, 3.3, 240, 0.4);
    r.cam(0.9, { gx: 6.8, gy: 3.4, dist: 30, dur: 1.8, pitch: 0.98, yaw: -0.2 });

    // 洪峰车流：C 口洪泛团陆续到场围攻节点（首只约在 6.3s 到达，连击到 T_DESTROY 冲垮网闸）
    r.at(2.3, () => { r.spawn('flood', 'C'); });
    r.at(4.4, () => { r.spawn('flood', 'C'); });
    r.at(5.0, () => { r.spawn('flood', 'C'); });
    r.at(5.8, () => { r.spawn('flood', 'C'); });
    r.at(6.6, () => { r.spawn('flood', 'C'); });

    r.say(4.4, 8.0, '洪泛团离开路线扑向节点 #4：对被隔离节点上的网闸造成双倍伤害，节点耐久已经见底。', '压力');
    r.cam(3.6, { gx: 6.6, gy: 3.6, dist: 19.5, dur: 1.2, pitch: 1.02, yaw: -0.24 });

    // ---------- 网闸被冲垮 → 旁路直通
    r.say(8.05, 12.4, '网闸被冲垮 —— 旁路直通：B、C 路线瞬间缩回旧专线（20→13 格 / 10→7 格），洪泛团掉头直插数据中心 Y！', '变局');
    r.vignette(8.0, 12.2, 7.6, 5.2, 250, 0.4);
    r.cam(8.25, { gx: 7.7, gy: 5.0, dist: 20, dur: 1.0, pitch: 1.03, yaw: -0.22 });

    // ---------- A 走廊投放协议降级
    r.say(12.5, 14.8, '同时把「协议降级」投到 A 走廊 (3,5)：范围 2.4 格内的普通链路临时变成旧链路。', '操作');
    r.moveTo(8.9, 10.2, { card: ['item', 'downgrade'] });
    r.label(9.2, 10.5, '拿起协议降级');
    r.down(10.4, 13.95);
    r.press(10.4, { card: ['item', 'downgrade'] }, 0.22);
    r.dragStart(10.42, 'item', 'downgrade');
    r.moveTo(10.55, 11.7, { cell: [3, 5] });
    r.label(10.6, 11.9, '投到 A 走廊 (3,5)');
    r.cam(10.3, { gx: 3.6, gy: 4.8, dist: 19, dur: 1.1, pitch: 1.02, yaw: -0.16 });
    r.press(12.0, { cell: [3, 5] }, 0.2);
    r.at(12.0, () => { r._dropItemAtCursor(); });

    // 木马此时正好踏入降级区域 → 旧链路显形
    r.at(11.2, () => { r.spawnOn('trojan', 'A', 3, 2); });
    r.say(14.9, d - 0.5, '协议降级让旧链路照出了伪装木马：拦截器与沙箱集火；洪泛团冲过旧专线，也在东侧被拦了下来。', '解说');
    r.cam(14.6, { gx: 8.0, gy: 4.6, dist: 23, dur: 1.2, pitch: 1.0, yaw: -0.2 });
    r.vignette(14.9, 17.6, 8.2, 4.8, 230, 0.36);

    // 直通后的后续车流：C 口沿旧专线直插 Y（东侧拦截器 + 沙箱交叉封锁）；B 口与 A 口保持压力
    r.at(9.2, () => { r.spawn('flood', 'C'); });
    r.at(9.9, () => { r.spawnOn('worm', 'B', 10, 1); });
    r.at(10.4, () => { r.spawnOn('worm', 'B', 9, 2); });
    r.at(11.4, () => { r.spawnOn('packer', 'C', 7, 4); });
    r.at(12.6, () => { r.spawnOn('worm', 'B', 9, 3); });
    r.at(13.4, () => { r.spawnOn('worm', 'B', 8, 3); });
    r.at(13.2, () => { r.spawnOn('flood', 'C', 7, 3); });
    r.at(16.0, () => { r.spawn('hotspot', 'B'); });
    r.say(d - 0.35, d + 5, '演示结束 · 点击右上角「退出演示」或按 Esc 返回主菜单', '提示');
  },
  camera(r, phase) {
    if (phase === 'open') { /* 全景由 reset 提供 */ }
  },
};

// ============================================================================
// 演示 3：气隙深层 · 第 16 波 · 蛰影现身
// ============================================================================
const DEMO_3 = {
  id: 'demo-3',
  title: '蛰影现身',
  mapId: 'map-3',
  mapName: '气隙深层',
  desc: 'Boss「蛰影」从办公网下行潜入：提权放出木马、锁死前方一段运维环迫使 B 改走顶行汇入西环，最后用修复进程「冗余切换」为友塔套盾并解除加密。',
  duration: 24.0,
  waveIndex: 15,
  nextWave: 16,
  seed: 20261228,
  setup(r) {
    const g = r.game;
    g.state.resources.compute = 5000;
    g.state.resources.intel = 5000;
    placeAt(r, 'interceptor', 2, 4, 0.0);
    placeAt(r, 'gatekeeper', 10, 1, 0); // 节点 #3 东节点
    placeAt(r, 'interceptor', 11, 4, 2.0);
    placeAt(r, 'interceptor', 6, 7, -1.15);
    placeAt(r, 'sandbox', 7, 7, 0);
    placeAt(r, 'repair', 8, 7, 0);
    g.state.resources.compute = 246;
    g.state.resources.intel = 64;

    // Boss 蛰影从 B 口（办公网下行）进入，自 (7,0) 沿气隙南桥南下
    g.spawnEnemy('zheYing', 'B', {});
    // A 口（运维跳板机）：蠕虫从节点 #1 之后的下行段出发，避免在节点复制
    spawnOnCell(g, 'worm', 'A', cellOf(g, 4, 2));
    // C 口（供应商远程维护）东环压力：两只蠕虫错峰出发
    spawnOnCell(g, 'worm', 'C', cellOf(g, 14, 1));
    spawnOnCell(g, 'worm', 'C', cellOf(g, 14, 3));
    // 东环上缓慢推进的一只洪泛团（演示期间走不到出口）
    spawnOnCell(g, 'flood', 'C', cellOf(g, 13, 5));
  },
  script(r) {
    const d = r.duration;
    // 致命时刻（通过标定得到）：提权、破坏、锁生效、技能释放
    const T_P1 = 3.8;   // 进入提权（护甲 25%，放出 3 个木马）
    const T_P2 = 13.95; // 进入破坏（护甲 0，移速/冷却强化）
    const T_LOCK = 17.55; // 链路封锁生效（= T_P2 + 1.6 蓄力 + 2.0 预警）
    const T_SEL = 19.95; // 点击选中修复进程
    const T_SKILL = 21.05; // 点击「冗余切换」

    r.say(0.15, T_P1 - 0.1, '第 16 波：Boss「蛰影」沿办公网下行，未显形前无法被单体锁定 —— 靠旧链路与沙箱照出它。', '态势');
    r.cam(0.9, { gx: 7.0, gy: 2.2, dist: 29, dur: 1.8, pitch: 0.98, yaw: -0.2 });

    // 西环 / 东环压力：蠕虫均从节点之后 / 入口错峰出发，保证被拦截器逐个点掉
    r.at(4.5, () => { r.spawnOn('worm', 'A', 4, 2); });
    r.at(8.0, () => { r.spawnOn('worm', 'A', 4, 2); });
    r.at(11.5, () => { r.spawnOn('worm', 'A', 4, 2); });
    r.at(15.2, () => { r.spawnOn('worm', 'A', 4, 2); });
    r.at(18.6, () => { r.spawnOn('worm', 'A', 4, 2); });
    r.at(0.5, () => { r.spawn('worm', 'C'); });
    r.at(3.4, () => { r.spawn('worm', 'C'); });
    r.at(6.6, () => { r.spawn('worm', 'C'); });
    r.at(10.0, () => { r.spawn('worm', 'C'); });

    // 提权
    r.say(T_P1 - 0.1, 9.4, '提权阶段：蛰影披上护甲（减伤 25%），放出 3 个伪装木马，踏入旧链路立刻显形。', '阶段');
    r.vignette(T_P1, T_P1 + 5.4, 7.0, 3.6, 230, 0.4);
    r.cam(T_P1 + 0.1, { gx: 7.2, gy: 3.6, dist: 19, dur: 1.1, pitch: 1.03, yaw: -0.2 });
    r.at(T_P1, () => {
      const g = r.game;
      const boss = g.state.enemies.find((e) => e.isBoss && !e.dead);
      if (boss) {
        boss.hp = Math.min(boss.hp, Math.floor(boss.maxHp * 0.66) - 4);
        g._damageEnemy(boss, 1, { source: 'demo' });
      }
    });
    r.say(9.5, T_P2 - 0.15, '蛰影在旧链路显形，被拦截器与沙箱持续集火；进入破坏阶段后护甲将彻底消散。', '态势');
    r.cam(9.9, { gx: 7.1, gy: 4.4, dist: 21, dur: 1.2, pitch: 1.0, yaw: -0.22 });

    // 破坏阶段
    r.say(T_P2 - 0.1, T_LOCK - 0.05, '破坏阶段：护甲消散、移速提升，蛰影开始蓄力「链路封锁」—— 预警 2 秒后锁死前方 3 格。', '阶段');
    r.cam(T_P2 - 0.2, { gx: 7.0, gy: 4.9, dist: 20, dur: 1.0, pitch: 1.04, yaw: -0.22 });
    r.at(T_P2, () => {
      const g = r.game;
      const boss = g.state.enemies.find((e) => e.isBoss && !e.dead);
      if (boss) {
        boss.hp = Math.min(boss.hp, Math.floor(boss.maxHp * 0.33) - 4);
        g._damageEnemy(boss, 1, { source: 'demo' });
      }
    });
    // 施法约 15.55s 时蛰影已踏入 (7,4)->(7,5) 这一段（cell=67），前方连续三格 (7,6)(6,6)(5,6) 被锁定；
    // 16.6s 勒索者从 (7,5) 冒出（封锁窗口已定，不影响选格），开火加密沙箱后于 17.55s 随封锁生效被迫折返。
    r.at(16.6, () => { r.spawnOn('ransomware', 'B', 7, 5); });

    // 封锁生效
    r.say(T_LOCK + 0.15, T_SEL - 0.3, '封锁生效：3 格运维环断开，B 改走顶行经节点 #1 汇入西环直奔 X，蛰影被迫掉头。', '变局');
    r.vignette(T_LOCK, T_LOCK + 2.1, 8.6, 3.6, 260, 0.4);
    r.cam(T_LOCK + 0.3, { gx: 8.8, gy: 3.4, dist: 24, dur: 1.1, pitch: 1.0, yaw: -0.22 });
    // 改道后的 B 链路（东环）继续来敌：从 B 入口出发，沿新路线在节点 #5 折向东环
    r.at(T_LOCK + 0.2, () => { r.spawnOn('worm', 'B', 7, 0); });
    r.at(T_LOCK + 0.5, () => { r.spawnOn('packer', 'B', 7, 0); });

    // 选中修复进程 → 释放冗余切换
    r.say(T_SEL - 0.3, T_SKILL + 0.8, '沙箱被勒索者加密无法开火：选中修复进程，释放「冗余切换」给友塔套盾并解除加密。', '操作');
    r.cam(T_SEL - 0.45, { gx: 7.4, gy: 6.6, dist: 16.5, dur: 1.0, pitch: 1.03, yaw: -0.2 });
    r.vignette(T_SKILL - 0.2, d - 0.4, 7.2, 6.9, 220, 0.36);
    r.moveTo(T_SEL - 0.8, T_SEL - 0.05, { cell: [8, 7] });
    r.press(T_SEL, { cell: [8, 7] }, 0.18);
    r.at(T_SEL + 0.01, () => { r.selectTower(r.towerById('repair')); });
    r.moveTo(T_SEL + 0.4, T_SKILL - 0.3, { sel: '#selection-panel .skill-btn' });
    r.label(T_SEL + 0.45, T_SKILL + 0.1, '点击「释放技能：冗余切换」');
    r.press(T_SKILL, { sel: '#selection-panel .skill-btn' }, 0.2);
    r.at(T_SKILL + 0.02, () => {
      const g = r.game;
      const rep = r.towerById('repair');
      if (rep) {
        const res = g.activateSkill(rep.id);
        void res;
        r._flushEvents(false);
      }
    });

    r.say(T_SKILL + 0.85, d - 0.55, '冗余切换生效：三座友塔套盾、加密清除，沙箱恢复开火。', '小结');
    r.say(d - 0.5, d + 5, '演示结束 · 点击右上角「退出演示」或按 Esc 返回主菜单', '提示');
  },
  camera(r, phase) {
    if (phase === 'open') { /* 全景由 reset 提供 */ }
  },
};

export const DEMOS = [DEMO_1, DEMO_2, DEMO_3];