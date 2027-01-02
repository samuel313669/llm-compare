// 编辑器应用核心：状态、历史事务、播放、选择、快捷键与各视图编排
import {
  addComp, addLayer, deleteLayer, createShapeItem, createTextAnimator, makeEffect, createMask, createPin, createEmitter,
  serializeProject, deserializeProject, findComp, nid, walkProps, LAYER_TYPE_NAMES, BLEND_MODE_NAMES
} from '../core/project.js';
import { toggleAnimation, addKeyframe, removeKeyframe, findKeyframeIndex, setPropValueAtTime, evalKeyframes, cloneValue } from '../core/property.js';
import { deepClone, fmtTime, rgbToHex, hexToRgb, mat4Invert, transformPoint } from '../core/util.js';
import { History } from '../core/history.js';
import { precomposeLayers, reparentLayer } from '../scene/host.js';
import { createColliderTarget } from '../core/particles.js';
import { TONE_PRESETS, updateToneParams, audioEngine } from '../core/audio.js';
import { CanvasView } from './canvas-view.js';
import { PropsView } from './properties.js';
import { TimelineView } from './timeline.js';
import { CurveView } from './curve-view.js';
import { NodesView } from './nodes-view.js';
import { typeMeta, collectAllKeyTimes, layerPropList } from './prop-utils.js';
import { svgIcon } from './prop-utils.js';

export function toast(msg, type = 'info', ms = 2200) {
  const wrap = document.getElementById('toastWrap');
  if (!wrap) return;
  const t = document.createElement('div');
  t.className = 'toast ' + (type || '');
  t.textContent = msg;
  wrap.appendChild(t);
  setTimeout(() => { t.style.transition = 'opacity .25s'; t.style.opacity = '0'; setTimeout(() => t.remove(), 280); }, ms);
}

export function openModal({ title, body, actions = [], width = null }) {
  const root = document.getElementById('modalRoot');
  return new Promise((resolve) => {
    const mask = document.createElement('div'); mask.className = 'modal-mask';
    const box = document.createElement('div'); box.className = 'modal';
    if (width) box.style.width = width + 'px';
    const h = document.createElement('h3'); h.textContent = title; box.appendChild(h);
    const b = document.createElement('div'); b.className = 'modal-body';
    if (typeof body === 'string') b.innerHTML = body; else if (body) b.appendChild(body);
    box.appendChild(b);
    const foot = document.createElement('div'); foot.className = 'modal-foot';
    const close = (val) => { mask.remove(); resolve(val); };
    for (const a of actions) {
      const btn = document.createElement('button'); btn.className = 'txt-btn ' + (a.cls || ''); btn.textContent = a.label;
      btn.addEventListener('click', async () => { const r = a.onClick ? await a.onClick(box) : a.value; if (r !== false) close(r); });
      foot.appendChild(btn);
    }
    box.appendChild(foot);
    mask.appendChild(box);
    mask.addEventListener('pointerdown', (e) => { if (e.target === mask) close(null); });
    root.appendChild(mask);
    const first = box.querySelector('input,select,textarea'); if (first) setTimeout(() => first.focus(), 30);
  });
}

const ADD_KINDS = [
  { key: 'text', label: '文字', color: '#ff8a5c', icon: '字' },
  { key: 'rect', label: '矩形', color: '#ffb454', icon: '▭' },
  { key: 'ellipse', label: '椭圆', color: '#ffc978', icon: '◯' },
  { key: 'path', label: '路径', color: '#f2a65a', icon: '✎' },
  { key: 'null', label: '空对象', color: '#8a94ab', icon: '✛' },
  { key: 'adjustment', label: '调整层', color: '#c792ea', icon: '调' },
  { key: 'precomp', label: '预合成', color: '#6cc7ff', icon: '合' },
  { key: 'camera', label: '摄像机', color: '#f2c14e', icon: '机' },
  { key: 'light', label: '灯光', color: '#ffe08a', icon: '光' },
  { key: 'solid3d', label: '三维几何', color: '#56d6a0', icon: '体' },
  { key: 'particles', label: '粒子', color: '#ff8a70', icon: '粒' },
  { key: 'field', label: '场', color: '#5fd6cc', icon: '场' },
  { key: 'tone', label: '音色', color: '#b58cff', icon: '♪' }
];

export class EditorApp {
  constructor({ project, host, renderer, audio }) {
    this.project = project;
    this.host = host;
    this.renderer = renderer;
    this.audio = audio || audioEngine;
    this.history = new History(project, 80);
    this.compId = project.activeCompId || (project.comps[0] && project.comps[0].id) || null;
    this.time = 0;
    this.playing = false;
    this.loop = true;
    this.sel = new Set();
    this.primaryId = null;
    this.activePropId = null;
    this.keySel = [];           // [{layerId, propId, t}]
    this.tool = 'select';
    this.showControls = true;
    this.showGrid = false;
    this.view = { zoom: 1, panX: 0, panY: 0 };
    this.dockTab = 'timeline';
    this.pathTarget = null;     // {kind:'item'|'mask', id}
    this.nodeSel = new Set();
    this.nodeLinkSel = null;
    this.curveMode = 'value';
    this.curveChannels = {};
    this.exportMode = null;
    this._lastTs = null;
    this._liveFlags = { props: false, timeline: false, curve: false };
    this._rafLive = false;
    this._restoreTimer = null;
    this._status = { renderMs: 0 };
    this.ui = {};
    this.dom = {};
  }

  // ---------- 基础访问 ----------
  get comp() {
    return findComp(this.project, this.compId) || this.project.comps[0] || null;
  }
  compById(id) { return findComp(this.project, id); }
  findLayer(id) { const c = this.comp; return c ? c.layers.find(l => l.id === id) || null : null; }
  primaryLayer() { return this.primaryId ? this.findLayer(this.primaryId) : null; }
  localTime(layer) { return this.time - (layer.startTime || 0); }
  evalProp(prop, layer, ltOverride) {
    const comp = this.comp;
    const lt = ltOverride != null ? ltOverride : this.localTime(layer);
    return this.host.evalProp(prop, layer, comp, lt, this.host.env());
  }
  layers() { return this.comp ? this.comp.layers : []; }

  // ---------- 初始化 ----------
  init() {
    const $ = (id) => document.getElementById(id);
    this.dom = {
      app: $('app'), projectName: $('projectName'), compSelect: $('compSelect'), btnAddComp: $('btnAddComp'),
      btnUndo: $('btnUndo'), btnRedo: $('btnRedo'), btnSave: $('btnSave'), btnOpen: $('btnOpen'), btnDemo: $('btnDemo'), btnHelp: $('btnHelp'),
      tpStart: $('tpStart'), tpPrevKey: $('tpPrevKey'), tpPrev: $('tpPrev'), tpPlay: $('tpPlay'), tpPlayIcon: $('tpPlayIcon'),
      tpNext: $('tpNext'), tpNextKey: $('tpNextKey'), tpLoop: $('tpLoop'), tcMain: $('tcMain'), tcSub: $('tcSub'),
      compList: $('compList'), compMeta: $('compMeta'), btnNewComp: $('btnNewComp'), addLayerGrid: $('addLayerGrid'), projectStats: $('projectStats'),
      stage: $('stage'), stageViewport: $('stageViewport'), canvasFrame: $('canvasFrame'), view: $('view'), overlay: $('overlay'),
      canvasBadge: $('canvasBadge'), stageEmpty: $('stageEmpty'), penHint: $('penHint'), statusTip: $('statusTip'), statusSel: $('statusSel'), statusRender: $('statusRender'),
      zoomLabel: $('zoomLabel'), chkShowControls: $('chkShowControls'), chkShowGrid: $('chkShowGrid'),
      btnZoomIn: $('btnZoomIn'), btnZoomOut: $('btnZoomOut'), btnZoomFit: $('btnZoomFit'),
      toolGroup: $('toolSelectGroup'), rpEmpty: $('rpEmpty'), rpContent: $('rpContent'),
      dock: $('dock'), dockTools: $('dockTools'), viewTimeline: $('viewTimeline'), viewCurve: $('viewCurve'), viewNodes: $('viewNodes'),
      fileOpen: $('fileOpen')
    };
    this._bindTopbar();
    this._buildAddGrid();
    // 视图
    this.ui.canvas = new CanvasView(this);
    this.ui.props = new PropsView(this);
    this.ui.timeline = new TimelineView(this);
    this.ui.curve = new CurveView(this);
    this.ui.nodes = new NodesView(this);
    this.ui.canvas.bind();
    this._bindKeyboard();
    window.addEventListener('beforeunload', () => { this._saveLocal(); });
    this.setDockTab('timeline');
    this.setTool('select');
    this.refreshAll();
    this._tick = this._tick.bind(this);
    requestAnimationFrame(this._tick);
  }

  _bindTopbar() {
    const d = this.dom;
    d.projectName.addEventListener('change', () => {
      const v = d.projectName.value.trim() || '未命名工程';
      if (v !== this.project.name) this.mutate('重命名工程', () => { this.project.name = v; });
      d.projectName.blur();
    });
    d.compSelect.addEventListener('change', () => this.switchComp(d.compSelect.value));
    d.btnAddComp.addEventListener('click', () => this.newCompDialog());
    d.btnUndo.addEventListener('click', () => this.undo());
    d.btnRedo.addEventListener('click', () => this.redo());
    d.btnSave.addEventListener('click', () => this.saveToFile());
    d.btnOpen.addEventListener('click', () => d.fileOpen.click());
    d.fileOpen.addEventListener('change', () => { const f = d.fileOpen.files[0]; if (f) this.openFromFile(f); d.fileOpen.value = ''; });
    d.btnDemo.addEventListener('click', () => this.loadDemo(true));
    d.btnHelp.addEventListener('click', () => this.showHelp());
    d.tpPlay.addEventListener('click', () => this.togglePlay());
    d.tpStart.addEventListener('click', () => { this.pause(); this.setTime(this.comp.workArea.start); });
    d.tpPrev.addEventListener('click', () => this.stepFrame(-1));
    d.tpNext.addEventListener('click', () => this.stepFrame(1));
    d.tpPrevKey.addEventListener('click', () => this.jumpKey(-1));
    d.tpNextKey.addEventListener('click', () => this.jumpKey(1));
    d.tpLoop.addEventListener('click', () => { this.loop = !this.loop; this.updateTransport(); });
    d.chkShowControls.addEventListener('change', () => { this.showControls = d.chkShowControls.checked; this.ui.canvas.drawOverlay(); });
    d.chkShowGrid.addEventListener('change', () => { this.showGrid = d.chkShowGrid.checked; this.ui.canvas.drawOverlay(); });
    d.btnZoomIn.addEventListener('click', () => this.ui.canvas.zoomBy(1.2));
    d.btnZoomOut.addEventListener('click', () => this.ui.canvas.zoomBy(1 / 1.2));
    d.btnZoomFit.addEventListener('click', () => { this.view.zoom = 1; this.view.panX = 0; this.view.panY = 0; this.ui.canvas.layout(); this.ui.canvas.renderNow(); this.ui.canvas.drawOverlay(); });
    d.toolGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('.tool-btn'); if (!btn) return;
      this.setTool(btn.dataset.tool);
    });
    document.querySelectorAll('.dock-tab').forEach(tab => tab.addEventListener('click', () => this.setDockTab(tab.dataset.tab)));
  }

  _buildAddGrid() {
    const wrap = this.dom.addLayerGrid;
    wrap.innerHTML = '';
    for (const a of ADD_KINDS) {
      const b = document.createElement('button');
      b.className = 'add-btn'; b.title = '添加' + a.label; b.dataset.kind = a.key;
      b.innerHTML = `<span class="ai" style="background:${a.color}">${a.icon}</span><span>${a.label}</span>`;
      b.addEventListener('click', () => this.addLayerQuick(a.key));
      wrap.appendChild(b);
    }
  }

  setTool(tool) {
    this.tool = tool;
    this.dom.toolGroup.querySelectorAll('.tool-btn').forEach(b => b.classList.toggle('active', b.dataset.tool === tool));
    this.dom.stageViewport.style.cursor = tool === 'pen' ? 'crosshair' : (tool === 'path' ? 'default' : 'default');
    this.ui.canvas && this.ui.canvas.updatePenHint();
    this.ui.canvas && this.ui.canvas.drawOverlay();
  }

  setDockTab(tab) {
    this.dockTab = tab;
    document.querySelectorAll('.dock-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tab));
    this.dom.viewTimeline.classList.toggle('hidden', tab !== 'timeline');
    this.dom.viewCurve.classList.toggle('hidden', tab !== 'curve');
    this.dom.viewNodes.classList.toggle('hidden', tab !== 'nodes');
    if (tab === 'timeline') { this.ui.timeline.buildTools(this.dom.dockTools); this.ui.timeline.refresh(); }
    else if (tab === 'curve') this.ui.curve.buildTools(this.dom.dockTools);
    else this.ui.nodes.buildTools(this.dom.dockTools);
    if (tab === 'curve') this.ui.curve.onShow && this.ui.curve.onShow();
    if (tab === 'nodes') this.ui.nodes.onShow && this.ui.nodes.onShow();
  }

  // ---------- 撤销 / 事务 ----------
  beginTx(label = '编辑') {
    if (!this.history.tx) this.history.begin(label);
  }
  endTx() {
    if (this.history.tx) this.history.commit();
    this.host.invalidate();
    this.refreshAll();
  }
  cancelTx() {
    if (this.history.tx) { this.history.cancel(); this.afterHistory(); }
  }
  mutate(label, fn) {
    try {
      if (this.history.tx) { const r = fn(); this.host.invalidate(); this.refreshAll(); return r; }
      const r = this.history.record(label, fn);
      this.host.invalidate();
      this.refreshAll();
      return r;
    } catch (e) {
      console.error(e);
      toast('操作失败：' + (e && e.message ? e.message : e), 'err', 3200);
      this.host.invalidate(); this.refreshAll();
      return undefined;
    }
  }
  undo() {
    if (!this.history.canUndo()) return;
    const label = this.history.undo();
    this.afterHistory();
    toast('已撤销：' + (label || '操作'));
  }
  redo() {
    if (!this.history.canRedo()) return;
    const label = this.history.redo();
    this.afterHistory();
    toast('已重做：' + (label || '操作'));
  }
  afterHistory() {
    this.host.invalidate();
    if (!findComp(this.project, this.compId)) this.compId = this.project.activeCompId || (this.project.comps[0] && this.project.comps[0].id);
    const comp = this.comp;
    if (comp) {
      this.sel = new Set([...this.sel].filter(id => comp.layers.some(l => l.id === id)));
      if (this.primaryId && !this.sel.has(this.primaryId)) this.primaryId = [...this.sel][this.sel.size - 1] || null;
      this.keySel = this.keySel.filter(k => this.sel.has(k.layerId));
      if (this.activePropId && this.primaryLayer()) {
        const exists = layerPropList(this.primaryLayer()).some(x => x.prop.id === this.activePropId) || this.primaryLayer().transform.position.id === this.activePropId;
        if (!exists) this.activePropId = null;
      }
      const graph = comp.nodeGraph;
      if (graph) {
        const ids = new Set((graph.nodes || []).map(n => n.id));
        this.nodeSel = new Set([...this.nodeSel].filter(id => ids.has(id)));
        if (this.nodeLinkSel && !(graph.links || []).some(l => l.id === this.nodeLinkSel)) this.nodeLinkSel = null;
      }
      this.time = Math.min(this.time, comp.duration);
    }
    this.refreshAll();
  }

  // ---------- 时间与播放 ----------
  setTime(t, opts = {}) {
    const comp = this.comp; if (!comp) return;
    t = Math.max(0, Math.min(comp.duration, t));
    const changed = Math.abs(t - this.time) > 1e-9;
    this.time = t;
    if (!opts.fromPlay && this.playing) {
      // 拖动时间时重新对齐声音
      this.audio.stop();
      this.audio.playComp(comp, t, (prop, layer, lt) => this.host.evalProp(prop, layer, layer._comp || comp, lt, this.host.env()));
    }
    if (changed || opts.force) {
      this.ui.canvas.renderNow();
      this.ui.canvas.drawOverlay();
      this.ui.timeline.updatePlayhead();
      this.ui.curve.updatePlayhead();
      this.updateTransport();
    }
  }
  stepFrame(dir) {
    const comp = this.comp; if (!comp) return;
    this.pause();
    const fps = comp.fps || 30;
    const cur = Math.round(this.time * fps);
    this.setTime((cur + dir) / fps);
  }
  jumpKey(dir) {
    const comp = this.comp; if (!comp) return;
    this.pause();
    const times = collectAllKeyTimes(comp, this.host);
    let target = null;
    if (dir > 0) target = times.find(t => t > this.time + 1e-3);
    else { const prev = times.filter(t => t < this.time - 1e-3); target = prev.length ? prev[prev.length - 1] : null; }
    if (target != null) this.setTime(target); else toast(dir > 0 ? '后面没有关键帧了' : '前面没有关键帧了');
  }
  togglePlay() { if (this.playing) this.pause(); else this.play(); }
  play() {
    const comp = this.comp; if (!comp) return;
    const wa = comp.workArea || { start: 0, end: comp.duration };
    this.audio.ensure();
    if (this.time >= wa.end - 1e-3 || this.time < wa.start - 1e-3) this.setTime(wa.start, { force: true });
    this.playing = true; this._lastTs = null;
    try { this.audio.playComp(comp, this.time, (prop, layer, lt) => this.host.evalProp(prop, layer, layer._comp || comp, lt, this.host.env())); } catch (e) { console.warn('音频播放失败', e); }
    this.updateTransport();
  }
  pause() {
    if (!this.playing) return;
    this.playing = false; this.audio.stop(); this.updateTransport();
  }
  _tick(now) {
    requestAnimationFrame(this._tick);
    if (this._rafLive) {
      this._rafLive = false;
      const f = this._liveFlags; this._liveFlags = { props: false, timeline: false, curve: false };
      if (f.timeline) this.ui.timeline.refresh();
      if (f.props) this.ui.props.refresh();
      if (f.curve) this.ui.curve.refresh();
    }
    if (!this.playing || this.exportMode) { this._lastTs = null; return; }
    const comp = this.comp; if (!comp) return;
    if (this._lastTs == null) { this._lastTs = now; return; }
    const dt = Math.min(0.1, (now - this._lastTs) / 1000);
    this._lastTs = now;
    const wa = comp.workArea || { start: 0, end: comp.duration };
    let nt = this.time + dt;
    if (nt >= wa.end) {
      if (this.loop && wa.end - wa.start > 0.05) {
        nt = wa.start + ((nt - wa.start) % (wa.end - wa.start));
        this.audio.stop();
        this.audio.playComp(comp, nt, (prop, layer, lt) => this.host.evalProp(prop, layer, layer._comp || comp, lt, this.host.env()));
      } else { this.setTime(wa.end, { fromPlay: true }); this.pause(); return; }
    } else if (nt < wa.start) nt = wa.start;
    this.setTime(nt, { fromPlay: true });
  }
  // 实时更新（拖动中）：不写历史、不重建侧重
  liveUpdate(opts = {}) {
    this.host.invalidate();
    this.ui.canvas.renderNow();
    this.ui.canvas.drawOverlay();
    const f = this._liveFlags;
    if (opts.fromProps) f.props = false; else f.props = true;
    f.timeline = true; f.curve = true;
    this._rafLive = true;
    this.updateTransport();
    this._checkAutoSave();
  }
  scheduleRefresh(opts = {}) {
    const f = this._liveFlags;
    if (opts.timeline) f.timeline = true;
    if (opts.props) f.props = true;
    if (opts.curve) f.curve = true;
    this._rafLive = true;
  }
  _checkAutoSave() {
    if (this._restoreTimer) clearTimeout(this._restoreTimer);
    this._restoreTimer = setTimeout(() => { this._restoreTimer = null; this._saveLocal(); }, 900);
  }
  _saveLocal() {
    try { localStorage.setItem('forge-motion-autosave', serializeProject(this.project)); } catch (e) { /* 存储已满时忽略 */ }
  }

  // ---------- 选择 ----------
  select(ids, opts = {}) {
    const comp = this.comp; if (!comp) return;
    const valid = (Array.isArray(ids) ? ids : [ids]).filter(id => id && comp.layers.some(l => l.id === id));
    if (opts.toggle) {
      for (const id of valid) {
        if (this.sel.has(id)) { this.sel.delete(id); if (this.primaryId === id) this.primaryId = null; }
        else { this.sel.add(id); this.primaryId = id; }
      }
      if (!this.sel.size) this.primaryId = null;
      else if (!this.primaryId || !this.sel.has(this.primaryId)) this.primaryId = [...this.sel][this.sel.size - 1];
    } else if (opts.add) {
      for (const id of valid) this.sel.add(id);
      if (valid.length) this.primaryId = valid[valid.length - 1];
    } else {
      this.sel = new Set(valid);
      this.primaryId = opts.primary || valid[valid.length - 1] || null;
    }
    this.keySel = this.keySel.filter(k => this.sel.has(k.layerId));
    if (this.pathTarget && !this.sel.has(this.pathTarget.layerId || '')) this.pathTarget = this.pathTarget && this._pathTargetLayerId() === this.primaryId ? this.pathTarget : this.pathTarget;
    if (this.activePropId && this.primaryId) {
      const layer = this.primaryLayer();
      const inList = layer ? layerPropList(layer).some(x => x.prop.id === this.activePropId) : false;
      if (!inList) this.activePropId = null;
    }
    this.refreshSelection();
  }
  _pathTargetLayerId() { return this.pathTarget ? this.pathTarget.layerId : null; }
  selectAll() { const c = this.comp; if (!c) return; this.select(c.layers.filter(l => l.type !== 'tone' || true).map(l => l.id)); }
  refreshSelection() {
    this.ui.timeline.refresh();
    this.ui.props.refresh();
    this.ui.curve.refresh();
    this.ui.canvas.drawOverlay();
    this.updateTransport();
  }

  // ---------- 合成管理 ----------
  switchComp(id) {
    if (!findComp(this.project, id) || id === this.compId) return;
    this.pause();
    this.project.activeCompId = id; this.compId = id;
    this.sel.clear(); this.primaryId = null; this.keySel = []; this.nodeSel.clear(); this.nodeLinkSel = null; this.activePropId = null; this.pathTarget = null;
    this.time = 0;
    this.view.zoom = 1; this.view.panX = 0; this.view.panY = 0;
    this.host.invalidate();
    this.refreshAll();
    this.ui.timeline.fitZoom && this.ui.timeline.fitZoom();
  }
  newCompDialog() {
    const body = document.createElement('div');
    body.style.display = 'flex'; body.style.flexDirection = 'column'; body.style.gap = '9px';
    const cur = this.comp || { width: 1920, height: 1080, fps: 30, duration: 15 };
    body.innerHTML = `
      <div class="form-row"><span>合成名称</span><input class="inp" id="ncName" value="合成 ${this.project.comps.length + 1}"></div>
      <div class="form-row"><span>宽度 × 高度</span><div style="display:flex;gap:6px"><input class="inp" id="ncW" type="number" value="${cur.width || 1920}"><input class="inp" id="ncH" type="number" value="${cur.height || 1080}"></div></div>
      <div class="form-row"><span>帧率</span><select class="sel-inp" id="ncFps"><option value="24">24 fps</option><option value="25">25 fps</option><option value="30" selected>30 fps</option><option value="60">60 fps</option></select></div>
      <div class="form-row"><span>时长（秒）</span><input class="inp" id="ncDur" type="number" min="1" max="120" step="1" value="15"></div>
      <p>新合成会加入项目并立即切换到它；之后可通过「添加图层 → 预合成」引用它。</p>`;
    openModal({
      title: '新建合成', body, actions: [
        { label: '取消', value: null },
        { label: '创建合成', cls: 'primary', onClick: (box) => {
          const name = box.querySelector('#ncName').value.trim() || '新合成';
          const w = Math.max(64, Math.min(4096, Math.round(+box.querySelector('#ncW').value || 1920)));
          const h = Math.max(64, Math.min(4096, Math.round(+box.querySelector('#ncH').value || 1080)));
          const fps = +box.querySelector('#ncFps').value || 30;
          const dur = Math.max(0.5, Math.min(300, +box.querySelector('#ncDur').value || 15));
          let id = null;
          this.mutate('新建合成', () => {
            const nc = addComp(this.project, { name, width: w, height: h, fps, duration: dur });
            this.project.activeCompId = nc.id; id = nc.id;
          });
          if (id) this.switchComp(id);
          return true;
        } }
      ]
    });
  }
  deleteComp(id) {
    if (this.project.comps.length <= 1) { toast('至少保留一个合成', 'err'); return; }
    const c = findComp(this.project, id); if (!c) return;
    this.mutate('删除合成', () => {
      this.project.comps = this.project.comps.filter(x => x.id !== id);
      for (const comp of this.project.comps) for (const l of comp.layers) {
        if (l.type === 'precomp' && l.source?.compId === id) l.source.compId = null;
      }
      if (this.project.activeCompId === id) this.project.activeCompId = this.project.comps[0].id;
    });
    if (this.compId === id) { this.compId = this.project.activeCompId; this.sel.clear(); this.primaryId = null; this.time = 0; this.refreshAll(); }
  }

  // ---------- 图层操作 ----------
  addLayerQuick(kind) {
    const comp = this.comp; if (!comp) { toast('请先新建合成', 'err'); return; }
    const cx = comp.width / 2, cy = comp.height / 2;
    let newId = null; let extraToast = null;
    this.mutate('添加' + (ADD_KINDS.find(a => a.key === kind)?.label || '图层'), () => {
      let layer = null;
      const mkShape = (itemType, name) => {
        const item = createShapeItem(this.project, itemType);
        if (itemType === 'rect') { item.size.value = [280, 170]; }
        else if (itemType === 'ellipse') { item.size.value = [210, 210]; }
        else if (itemType === 'path') {
          const pts = [[-110, -70], [-30, -112], [96, -76], [118, 40], [24, 102], [-86, 76]];
          item.path.value = { closed: true, vertices: pts.map(p => ({ v: [p[0], p[1]], in: [0, 0], out: [0, 0] })) };
        }
        item.name = name;
        layer = addLayer(this.project, comp, 'shape', { name, shapeItems: [item] });
        layer.shape.style.fill.color.value = [0.94, 0.68, 0.36, 1];
        layer.transform.position.value = [cx, cy, 0];
        layer.transform.anchor.value = itemType === 'path' ? [0, 0, 0] : [0, 0, 0];
        return layer;
      };
      if (kind === 'text') {
        layer = addLayer(this.project, comp, 'text', { name: '文字' });
        layer.text.content = '锻字';
        layer.text.fontSize.value = 128;
        layer.transform.position.value = [cx, cy, 0];
        layer.text.fill.value = [0.96, 0.9, 0.82, 1];
      } else if (kind === 'rect') mkShape('rect', '矩形');
      else if (kind === 'ellipse') mkShape('ellipse', '椭圆');
      else if (kind === 'path') mkShape('path', '路径');
      else if (kind === 'null') {
        layer = addLayer(this.project, comp, 'null', { name: '空对象' });
        layer.transform.position.value = [cx, cy, 0];
      } else if (kind === 'adjustment') {
        layer = addLayer(this.project, comp, 'adjustment', { name: '调整层' });
      } else if (kind === 'precomp') {
        const sub = addComp(this.project, { name: '合成 ' + (this.project.comps.length + 1), width: comp.width, height: comp.height, fps: comp.fps, duration: comp.duration, bgColor: comp.bgColor });
        layer = addLayer(this.project, comp, 'precomp', { name: '预合成', compId: sub.id });
        layer.transform.anchor.value = [comp.width / 2, comp.height / 2, 0];
        layer.transform.position.value = [cx, cy, 0];
        extraToast = '已新建子合成「' + sub.name + '」，可在合成下拉框中切换进去编辑';
      } else if (kind === 'camera') {
        layer = addLayer(this.project, comp, 'camera', { name: '摄像机', position: [cx, cy, -1500], target: [cx, cy, 0] });
        comp.activeCameraId = layer.id;
      } else if (kind === 'light') {
        layer = addLayer(this.project, comp, 'light', { name: '灯光', position: [cx - 360, cy - 420, -460], target: [cx, cy, 0], intensity: 140, castShadow: false });
        layer.light.castShadow = true;
      } else if (kind === 'solid3d') {
        // 优先引用当前选中的形状 / 文字图层，否则使用立方体
        const src = comp.layers.find(l => l.id === this.primaryId && (l.type === 'shape' || l.type === 'text'))
          || comp.layers.find(l => l.type === 'shape' || l.type === 'text');
        if (src) {
          layer = addLayer(this.project, comp, 'solid3d', { name: '三维几何', sourceKind: src.type, sourceLayerId: src.id });
          layer.source.kind = src.type; layer.source.layerId = src.id;
          layer.transform.position.value = [cx, cy, 0];
          layer.extrude.depth.value = 90;
          layer.material.baseColor.value = [0.78, 0.8, 0.85, 1];
          layer.material.metalness.value = 0.85; layer.material.roughness.value = 0.3;
          layer.material.emission.value = [1, 0.45, 0.12, 1]; layer.material.emissionStrength.value = 0.6;
        } else {
          layer = addLayer(this.project, comp, 'solid3d', { name: '三维几何 · 立方体', sourceKind: 'box' });
          layer.source.kind = 'box'; layer.source.layerId = null;
          layer.transform.position.value = [cx, cy, 0];
          layer.material.baseColor.value = [0.78, 0.8, 0.85, 1];
          layer.material.metalness.value = 0.85; layer.material.roughness.value = 0.3;
        }
        if (!comp.layers.some(l => l.type === 'light')) {
          const li = addLayer(this.project, comp, 'light', { name: '主光', position: [cx - 380, cy - 480, -520], target: [cx, cy, 0], intensity: 160, castShadow: true });
          li.light.castShadow = true; li.inPoint = 0; li.outPoint = comp.duration;
        }
      } else if (kind === 'particles') {
        layer = addLayer(this.project, comp, 'particles', {
          name: '粒子', particles: {
            seed: 7,
            emitter: {
              emitStart: 0, emitEnd: comp.duration, rate: 70, burst: 40, lifetime: 2.2,
              size: 14, sizeEnd: 3, colorStart: [1, 0.78, 0.42, 1], colorEnd: [1, 0.25, 0.08, 1],
              speed: 380, spread: 50, direction: [0, -1, 0],
            },
          },
        });
        layer.transform.position.value = [cx, cy, 0];
      } else if (kind === 'field') {
        layer = addLayer(this.project, comp, 'field', { name: '场' });
        layer.field.fieldType = 'falloff'; layer.field.radius.value = 420; layer.field.strength.value = 120;
        layer.transform.position.value = [cx, cy, 0];
      } else if (kind === 'tone') {
        layer = addLayer(this.project, comp, 'tone', { name: '音色', tone: { preset: 'bell', events: [{ t: 0.2, dur: 2.4, vel: 1 }] } });
        layer.tone.preset = 'bell';
        updateToneParams(this.project, layer, 'bell');
        layer.tone.events = [{ t: 0.2, dur: 2.4, vel: 1 }];
      }
      newId = layer ? layer.id : null;
    });
    if (newId) this.select([newId]);
    if (kind === 'path') this.setTool('path');
    if (extraToast) toast(extraToast, 'info', 3200);
  }

  deleteSelectedLayers() {
    const ids = [...this.sel]; if (!ids.length) return;
    this.mutate('删除图层', () => { for (const id of ids) deleteLayer(this.project, this.comp, id); });
    this.sel.clear(); this.primaryId = null; this.keySel = []; this.activePropId = null;
    this.refreshSelection();
  }
  duplicateSelectedLayers() {
    const ids = [...this.sel]; if (!ids.length) return;
    const comp = this.comp; const newIds = [];
    this.mutate('复制图层', () => {
      for (const id of ids) {
        const idx = comp.layers.findIndex(l => l.id === id); if (idx < 0) continue;
        const src = comp.layers[idx];
        const copy = deepClone(src);
        copy.id = nid(this.project, 'l');
        copy.name = src.name + ' 副本';
        walkProps(copy, (p) => { p.id = 'p' + (this.project.nextId++); delete p._exprError; });
        for (const m of copy.masks || []) m.id = nid(this.project, 'm');
        for (const e of copy.effects || []) e.id = nid(this.project, 'e');
        if (copy.matte) copy.matte.sourceId = null;
        if (copy.parentId === id) copy.parentId = src.parentId || null;
        Object.defineProperty(copy, '_comp', { value: comp, enumerable: false, writable: true, configurable: true });
        comp.layers.splice(idx, 0, copy);
        newIds.push(copy.id);
      }
    });
    if (newIds.length) this.select(newIds);
  }
  moveLayerOrder(id, dir) {
    const comp = this.comp; const idx = comp.layers.findIndex(l => l.id === id); if (idx < 0) return;
    const j = idx + dir; if (j < 0 || j >= comp.layers.length) return;
    this.mutate('调整图层顺序', () => {
      const [l] = comp.layers.splice(idx, 1); comp.layers.splice(j, 0, l);
    });
  }
  renameLayer(layer, name) {
    name = name.trim(); if (!name || name === layer.name) return;
    this.mutate('重命名图层', () => { layer.name = name; });
  }
  toggleLayerFlag(layer, flag) {
    this.mutate(flag === 'visible' ? '切换显隐' : (flag === 'locked' ? '切换锁定' : '切换运动模糊'), () => {
      if (flag === 'visible') layer.visible = layer.visible === false ? true : false;
      else if (flag === 'locked') layer.locked = !layer.locked;
      else if (flag === 'motionBlur') layer.motionBlur = !layer.motionBlur;
    });
  }
  precomposeSelected() {
    const ids = [...this.sel]; if (!ids.length) { toast('请先选择要预合成的图层', 'err'); return; }
    const comp = this.comp;
    let res = null;
    this.mutate('预合成', () => {
      res = precomposeLayers(this.project, comp, ids, null, this.time, this.host);
      if (res && res.comp) {
        for (const l of res.comp.layers) {
          try { Object.defineProperty(l, '_comp', { value: res.comp, enumerable: false, writable: true, configurable: true }); } catch (e) { /* */ }
        }
      }
    });
    if (res && res.layer) this.select([res.layer.id]);
    if (res) toast('已预合成为「' + res.comp.name + '」，可双击进入编辑', 'ok');
  }
  setParent(layer, parentId) {
    try {
      this.mutate('设置父级', () => { reparentLayer(this.project, this.comp, layer.id, parentId || null, this.time, this.host); });
    } catch (e) { toast('设置父级失败：' + e.message, 'err'); }
  }

  // ---------- 属性写入 ----------
  writeProp(prop, layer, value, opts = {}) {
    const lt = opts.lt != null ? opts.lt : this.localTime(layer);
    if (prop.keyframes && prop.keyframes.length) setPropValueAtTime(prop, lt, value);
    else prop.value = cloneValue(prop.type, value);
    if (prop._exprError) prop._exprError = null;
  }
  // 在属性面板里实时/提交修改
  applyPropLive(prop, layer, value, label) {
    this.beginTx(label || '修改参数');
    this.writeProp(prop, layer, value);
    this.liveUpdate({ fromProps: true });
  }
  applyPropCommit(prop, layer, value, label) {
    if (this.history.tx) {
      this.writeProp(prop, layer, value);
      this.endTx();
    } else {
      this.mutate(label || '修改参数', () => { this.writeProp(prop, layer, value); });
    }
  }
  toggleStopwatch(prop, layer) {
    const lt = this.localTime(layer);
    this.mutate('切换关键帧动画', () => { toggleAnimation(prop, lt); });
  }
  toggleKeyframeAtTime(prop, layer) {
    const lt = this.localTime(layer);
    this.mutate('添加/删除关键帧', () => {
      const i = findKeyframeIndex(prop, lt);
      if (i >= 0) removeKeyframe(prop, lt);
      else addKeyframe(prop, lt, this.evalProp(prop, layer, lt));
    });
  }

  // ---------- 关键帧选择 ----------
  isKeySelected(layerId, propId, t) { return this.keySel.some(k => k.layerId === layerId && k.propId === propId && Math.abs(k.t - t) < 1e-4); }
  setKeySelection(items, mode = 'replace') {
    if (mode === 'replace') this.keySel = items.map(x => ({ layerId: x.layerId, propId: x.propId, t: x.t }));
    else if (mode === 'add') { for (const it of items) if (!this.isKeySelected(it.layerId, it.propId, it.t)) this.keySel.push({ layerId: it.layerId, propId: it.propId, t: it.t }); }
    else if (mode === 'toggle') {
      for (const it of items) {
        const i = this.keySel.findIndex(k => k.layerId === it.layerId && k.propId === it.propId && Math.abs(k.t - it.t) < 1e-4);
        if (i >= 0) this.keySel.splice(i, 1); else this.keySel.push({ layerId: it.layerId, propId: it.propId, t: it.t });
      }
    }
    this.ui.timeline.refreshKfSelection();
    this.ui.curve.refreshKfSelection && this.ui.curve.refreshKfSelection();
    this.ui.props.scheduleRefresh();
  }
  clearKeySelection() { if (!this.keySel.length) return; this.keySel = []; this.ui.timeline.refreshKfSelection(); this.ui.curve.refreshKfSelection && this.ui.curve.refreshKfSelection(); this.ui.props.scheduleRefresh(); }
  getSelectedKeys() {
    const out = [];
    for (const item of this.keySel) {
      const layer = this.findLayer(item.layerId); if (!layer) continue;
      const prop = layerPropList(layer).find(x => x.prop.id === item.propId)?.prop; if (!prop) continue;
      const kf = (prop.keyframes || []).find(k => Math.abs(k.t - item.t) < 1e-4); if (!kf) continue;
      out.push({ layerId: item.layerId, propId: item.propId, layer, prop, kf, t: kf.t });
    }
    return out;
  }
  deleteSelectedKeys() {
    const items = this.getSelectedKeys(); if (!items.length) return;
    this.mutate('删除关键帧', () => {
      for (const it of items) removeKeyframe(it.prop, it.kf.t);
    });
    this.keySel = [];
  }
  copySelectedKeys() {
    const items = this.getSelectedKeys(); if (!items.length) return;
    const minT = Math.min(...items.map(it => it.t));
    this.keyClipboard = items.map(it => ({ layerId: it.layerId, propId: it.propId, dt: it.t - minT, kf: deepClone(it.kf) }));
    toast('已复制 ' + items.length + ' 个关键帧');
  }
  pasteKeys() {
    const clip = this.keyClipboard || []; if (!clip.length) { toast('剪贴板里没有关键帧', 'err'); return; }
    this.mutate('粘贴关键帧', () => {
      for (const c of clip) {
        const layer = this.findLayer(c.layerId); if (!layer) continue;
        const prop = layerPropList(layer).find(x => x.prop.id === c.propId)?.prop; if (!prop) continue;
        const nt = this.time - (layer.startTime || 0) + c.dt;
        const kf = deepClone(c.kf); kf.t = nt;
        prop.keyframes = prop.keyframes || [];
        const i = findKeyframeIndex(prop, nt); if (i >= 0) prop.keyframes.splice(i, 1);
        prop.keyframes.push(kf); prop.keyframes.sort((a, b) => a.t - b.t);
      }
    });
    toast('已在当前时间粘贴 ' + clip.length + ' 个关键帧');
  }
  setSelectedKeysInterp(mode) {
    const items = this.getSelectedKeys(); if (!items.length) { toast('请先在时间轴选择关键帧', 'err'); return; }
    this.mutate('设置关键帧插值', () => {
      for (const it of items) { it.kf.interpOut = mode === 'hold' ? 'hold' : 'bezier'; it.kf.interpIn = 'bezier'; }
    });
    toast(mode === 'hold' ? '已设为定格' : (mode === 'linear' ? '已设为线性缓动' : '已设为缓入缓出'));
  }
  setSelectedKeysEase(ease) {
    const items = this.getSelectedKeys(); if (!items.length) return;
    this.mutate('设置缓动', () => {
      for (const it of items) { it.kf.easeOut = ease.out.slice(); it.kf.easeIn = ease.in.slice(); it.kf.interpIn = 'bezier'; }
    });
  }

  // ---------- 全量刷新 ----------
  refreshAll() {
    const comp = this.comp;
    if (!comp) return;
    this.project.activeCompId = comp.id;
    const d = this.dom;
    d.projectName.value = this.project.name || '未命名工程';
    // 合成下拉
    d.compSelect.innerHTML = '';
    for (const c of this.project.comps) {
      const o = document.createElement('option'); o.value = c.id; o.textContent = `${c.name} · ${c.width}×${c.height}`; if (c.id === comp.id) o.selected = true; d.compSelect.appendChild(o);
    }
    this._refreshCompList();
    this._refreshStats();
    this.ui.canvas.onCompChanged();
    this.ui.timeline.refresh();
    this.ui.props.refresh();
    this.ui.curve.refresh();
    this.ui.nodes.refresh();
    this.ui.canvas.renderNow();
    this.ui.canvas.drawOverlay();
    this.updateTransport();
    this._updateStatusSel();
  }
  _refreshCompList() {
    const comp = this.comp; const box = this.dom.compList; box.innerHTML = '';
    for (const c of this.project.comps) {
      const item = document.createElement('div'); item.className = 'comp-item' + (c.id === comp.id ? ' active' : ''); item.dataset.id = c.id;
      item.innerHTML = `<span class="ci-icon">${svgIcon('comp', 12)}</span><span class="ci-body"><b>${escapeHtml(c.name)}</b><span>${c.width}×${c.height} · ${c.fps}fps · ${c.duration}s · ${c.layers.length} 层</span></span>`;
      const del = document.createElement('button'); del.className = 'ci-del'; del.title = '删除合成'; del.textContent = '✕';
      del.addEventListener('click', (e) => { e.stopPropagation(); this.deleteComp(c.id); });
      item.appendChild(del);
      item.addEventListener('click', () => this.switchComp(c.id));
      item.addEventListener('dblclick', () => this.renameComp(c));
      box.appendChild(item);
    }
    this.dom.compMeta.textContent = `${this.project.comps.length} 个合成`;
  }
  renameComp(c) {
    openModal({
      title: '重命名合成', body: `<div class="form-row"><span>合成名称</span><input class="inp" id="rcName" value="${escapeAttr(c.name)}"></div>`,
      actions: [{ label: '取消', value: null }, { label: '保存', cls: 'primary', onClick: (box) => { const v = box.querySelector('#rcName').value.trim(); if (v) this.mutate('重命名合成', () => { c.name = v; }); return true; } }]
    });
  }
  _refreshStats() {
    const comp = this.comp; let keys = 0, exprs = 0, nodes = 0, links = 0; let props = 0;
    for (const l of comp.layers) {
      walkProps(l, (p) => { props++; if (p.keyframes && p.keyframes.length) keys += p.keyframes.length; if (p.expr && p.expr.trim()) exprs++; });
      nodes += l.nodes ? l.nodes.length : 0;
    }
    if (comp.nodeGraph) { nodes += comp.nodeGraph.nodes.length; links += comp.nodeGraph.links.length; }
    const cells = [[comp.layers.length, '当前合成图层'], [keys, '关键帧'], [props, '可动画参数'], [exprs, '表达式'], [nodes, '节点' + (links ? ' / ' + links + ' 连线' : '')], [`${comp.duration}s`, '时长 · ' + comp.fps + 'fps']];
    this.dom.projectStats.innerHTML = cells.map(([v, l]) => `<div class="stat-cell"><b>${v}</b><span>${l}</span></div>`).join('');
  }

  updateTransport() {
    const comp = this.comp; if (!comp) return; const d = this.dom;
    const fps = comp.fps || 30;
    const frame = Math.round(this.time * fps);
    const total = Math.round(comp.duration * fps);
    const ff = frame % fps; const secs = Math.floor(frame / fps);
    const ss = secs % 60, mm = Math.floor(secs / 60) % 60, hh = Math.floor(secs / 3600);
    const pad = (n) => String(n).padStart(2, '0');
    d.tcMain.textContent = `${pad(hh)}:${pad(mm)}:${pad(ss)}:${pad(ff)}`;
    d.tcSub.textContent = `${this.time.toFixed(3)}s · 帧 ${frame} / ${total}`;
    d.tpPlayIcon.innerHTML = this.playing ? '<path d="M4 2.5h3v11H4zM9 2.5h3v11H9z"/>' : '<path d="M4 2.5v11L13 8z"/>';
    d.tpLoop.classList.toggle('on', !!this.loop);
    d.btnUndo.disabled = !this.history.canUndo();
    d.btnRedo.disabled = !this.history.canRedo();
    d.zoomLabel.textContent = Math.round(this.view.zoom * 100) + '%';
    if (this.ui.timeline && this.ui.timeline.updatePlayhead) this.ui.timeline.updatePlayhead();
    if (this.ui.curve && this.ui.curve.updatePlayhead) this.ui.curve.updatePlayhead();
    if (d.statusRender) { const s = this._status; d.statusRender.textContent = s.renderMs ? `WebGL2 · ${s.renderMs.toFixed(1)} ms` : 'WebGL2'; }
  }
  _updateStatusSel() {
    const layer = this.primaryLayer(); const d = this.dom;
    if (!layer) { d.statusSel.textContent = '未选择图层'; return; }
    const n = this.sel.size;
    d.statusSel.textContent = n > 1 ? `已选择 ${n} 个图层 · 主选「${layer.name}」` : `已选择「${layer.name}」 · ${typeMeta(layer.type).label}`;
  }
  toast(msg, type, ms) { toast(msg, type, ms); }

  // ---------- 保存 / 打开 / 示例 ----------
  saveToFile() {
    try {
      const json = serializeProject(this.project);
      localStorage.setItem('forge-motion-autosave', json);
      const blob = new Blob([json], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = (this.project.name || 'forge-motion') + '.forge.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      toast('已保存到本地文件与浏览器缓存', 'ok');
    } catch (e) { toast('保存失败：' + e.message, 'err'); }
  }
  openFromFile(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const p = deserializeProject(String(reader.result));
        if (!p || !Array.isArray(p.comps) || !p.comps.length) throw new Error('不是有效的工程文件');
        this.loadProject(p);
        toast('已打开「' + (p.name || file.name) + '」', 'ok');
      } catch (e) { toast('打开失败：' + e.message, 'err', 3200); }
    };
    reader.readAsText(file);
  }
  loadProject(project) {
    this.pause();
    const attached = deserializeProject(serializeProject(project));
    for (const k of Object.keys(this.project)) delete this.project[k];
    Object.assign(this.project, attached);
    this.history = new History(this.project, 80);
    this.host.setProject ? this.host.setProject(this.project) : (this.host.project = this.project);
    this.host.invalidate();
    this.compId = this.project.activeCompId || this.project.comps[0].id;
    this.sel.clear(); this.primaryId = null; this.keySel = []; this.nodeSel.clear(); this.nodeLinkSel = null; this.activePropId = null; this.pathTarget = null;
    this.time = 0; this.view = { zoom: 1, panX: 0, panY: 0 };
    this.refreshAll();
  }
  async loadDemo(confirmFirst) {
    if (confirmFirst) {
      const ok = await openModal({
        title: '载入默认示例「锻字」', body: '<p>这会用 15 秒示例工程「锻字」替换当前工程（未保存的改动将丢失）。示例包含四段式动效、三维文字、节点图、场、粒子碰撞、灯光、摄像机景深与音色配乐。</p>',
        actions: [{ label: '取消', value: false }, { label: '载入示例', cls: 'primary', value: true }]
      });
      if (!ok) return;
    }
    if (this.demoBuilder) {
      const proj = this.demoBuilder();
      this.loadProject(proj);
      toast('已载入默认示例「锻字」', 'ok');
    }
  }
  showHelp() {
    openModal({
      title: '快捷键与操作提示', width: 560,
      body: `<div class="help-grid">
        <div class="help-item"><span>播放 / 暂停</span><kbd>空格</kbd></div>
        <div class="help-item"><span>上一帧 / 下一帧</span><kbd>← / →</kbd> 或 <kbd>, / .</kbd></div>
        <div class="help-item"><span>上一个 / 下一个关键帧</span><kbd>J / K</kbd></div>
        <div class="help-item"><span>跳到开头 / 结尾</span><kbd>Home / End</kbd></div>
        <div class="help-item"><span>选择 / 钢笔 / 路径工具</span><kbd>V / G / A</kbd></div>
        <div class="help-item"><span>微移选中图层（Shift ×10）</span><kbd>方向键</kbd></div>
        <div class="help-item"><span>复制图层</span><kbd>Ctrl + D</kbd></div>
        <div class="help-item"><span>复制 / 粘贴关键帧</span><kbd>Ctrl + C / V</kbd></div>
        <div class="help-item"><span>预合成所选图层</span><kbd>Ctrl + Shift + C</kbd></div>
        <div class="help-item"><span>缓入缓出 / 线性 / 定格</span><kbd>F9 / Shift+F9 / Ctrl+Alt+H</kbd></div>
        <div class="help-item"><span>删除所选图层或关键帧</span><kbd>Delete</kbd></div>
        <div class="help-item"><span>撤销 / 重做</span><kbd>Ctrl + Z / Ctrl + Shift + Z</kbd></div>
        <div class="help-item"><span>保存 / 打开工程</span><kbd>Ctrl + S / Ctrl + O</kbd></div>
        <div class="help-item"><span>缩放画布视图</span><kbd>Ctrl / Alt + 滚轮</kbd></div>
        <div class="help-item"><span>平移画布视图</span><kbd>按住鼠标中键拖动</kbd></div>
      </div>
      <p style="margin-top:4px">画布：拖动选择框移动图层；拖动四角 / 四边手柄缩放；拖动顶部圆形手柄旋转；拖动十字锚点移动锚点而画面保持不动（自动补偿位置）。时间轴：在图层条上拖动移动，拖两端裁剪入出点；在属性行拖动菱形移动关键帧；空白处框选；选中关键帧后拖动右侧橙色 ⇔ 手柄可按比例拉伸时间。节点编辑器：从输出端口拖到输入端口连接，点击输入端口可断开或改接，Shift 多选节点后可封装为组。</p>`,
      actions: [{ label: '知道了', cls: 'primary', value: true }]
    });
  }

  // ---------- 键盘 ----------
  _bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      const t = e.target;
      const typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
      if (this.exportMode) return;
      const ctrl = e.ctrlKey || e.metaKey;
      if (typing) {
        if (e.key === 'Escape') t.blur();
        return;
      }
      const comp = this.comp; if (!comp) return;
      if (e.code === 'Space') { e.preventDefault(); this.togglePlay(); return; }
      if (ctrl && !e.shiftKey && e.key.toLowerCase() === 'z') { e.preventDefault(); this.undo(); return; }
      if (ctrl && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) { e.preventDefault(); this.redo(); return; }
      if (ctrl && e.key.toLowerCase() === 's') { e.preventDefault(); this.saveToFile(); return; }
      if (ctrl && e.key.toLowerCase() === 'o') { e.preventDefault(); this.dom.fileOpen.click(); return; }
      if (ctrl && e.shiftKey && e.key.toLowerCase() === 'c') { e.preventDefault(); this.precomposeSelected(); return; }
      if (ctrl && e.key.toLowerCase() === 'd') { e.preventDefault(); this.duplicateSelectedLayers(); return; }
      if (ctrl && e.key.toLowerCase() === 'c') { if (this.keySel.length) { e.preventDefault(); this.copySelectedKeys(); } return; }
      if (ctrl && e.key.toLowerCase() === 'v') { if (this.keyClipboard && this.keyClipboard.length) { e.preventDefault(); this.pasteKeys(); } return; }
      if (ctrl && e.key.toLowerCase() === 'a') { e.preventDefault(); this.selectAll(); return; }
      if (e.key === 'F9') { e.preventDefault(); this.setSelectedKeysInterp(e.shiftKey ? 'linear' : 'ease'); return; }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        if (this.dockTab === 'nodes' && this.ui.nodes.handleDelete && this.ui.nodes.handleDelete()) return;
        if (this.tool === 'path' && this.ui.canvas.deleteSelectedVertex && this.ui.canvas.deleteSelectedVertex()) return;
        if (this.keySel.length) this.deleteSelectedKeys(); else this.deleteSelectedLayers();
        return;
      }
      if (e.key === 'Escape') {
        if (this.tool === 'pen') { this.ui.canvas.cancelPen(); return; }
        if (this.keySel.length) { this.clearKeySelection(); return; }
        if (this.tool !== 'select') { this.setTool('select'); return; }
        this.select([]); return;
      }
      if (e.key === 'Enter') { if (this.tool === 'pen') { this.ui.canvas.finishPen(); e.preventDefault(); } return; }
      if (e.key === 'Home') { e.preventDefault(); this.pause(); this.setTime(comp.workArea.start); return; }
      if (e.key === 'End') { e.preventDefault(); this.pause(); this.setTime(comp.workArea.end); return; }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        if (e.ctrlKey) { this.stepFrame(e.key === 'ArrowLeft' ? -1 : 1); return; }
        if (e.altKey) { this.jumpKey(e.key === 'ArrowLeft' ? -1 : 1); return; }
        const dx = (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 10 : 1);
        this.nudgeSelected(dx, 0);
        return;
      }
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        if (e.altKey) { this.jumpKey(e.key === 'ArrowUp' ? -1 : 1); return; }
        const dy = (e.key === 'ArrowUp' ? -1 : 1) * (e.shiftKey ? 10 : 1);
        this.nudgeSelected(0, dy);
        return;
      }
      if (e.key === ',' || e.key === '.') { e.preventDefault(); this.stepFrame(e.key === ',' ? -1 : 1); return; }
      if (e.key.toLowerCase() === 'j') { this.jumpKey(-1); return; }
      if (e.key.toLowerCase() === 'k') { this.jumpKey(1); return; }
      if (!ctrl && !e.altKey) {
        const k = e.key.toLowerCase();
        if (k === 'v') this.setTool('select');
        else if (k === 'g') this.setTool('pen');
        else if (k === 'a') this.setTool('path');
      }
    });
  }
  nudgeSelected(dx, dy) {
    if (!this.sel.size) return;
    const comp = this.comp;
    this.mutate('微移图层', () => {
      for (const id of this.sel) {
        const layer = this.findLayer(id); if (!layer || layer.locked) continue;
        const pos = layer.transform.position;
        const cur = this.evalProp(pos, layer);
        let ddx = dx, ddy = dy;
        if (layer.parentId) {
          const pm = this.host.parentMatrix(layer, comp, this.time, this.host.env());
          const inv = mat4Invert(pm);
          const a = transformPoint(inv, [dx, dy, 0]);
          const o = transformPoint(inv, [0, 0, 0]);
          ddx = a[0] - o[0]; ddy = a[1] - o[1];
        }
        const nv = [cur[0] + ddx, cur[1] + ddy, cur[2] || 0];
        this.writeProp(pos, layer, nv);
      }
    });
  }
}

export function escapeHtml(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
export function escapeAttr(s) { return escapeHtml(s); }