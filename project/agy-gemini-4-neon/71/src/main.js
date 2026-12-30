// ForgeMotion AE — Main Studio Bootstrap, Playback Loop, Shortcuts & window.videoExport API

import { clamp } from './core/math.js';
import { loadBuiltinFonts } from './core/fonts.js';
import {
  createEmptyProject, createComp, createLayer, createShapeItem,
  precomposeLayersInPlace, HistoryManager, serializeProject, deserializeProject, nextId
} from './core/project.js';
import { findAdjacentKeyframeTime, cloneVal } from './core/animation.js';
import { ParticleSystemManager } from './simulation/particles.js';
import { ForgeAudioEngine, evaluateAudioLayerAmplitude } from './simulation/audio.js';
import { ForgeRenderer } from './render/renderer.js';
import { ViewportOverlay } from './render/overlays.js';
import { ProjectPanel } from './ui/project-panel.js';
import { InspectorPanel } from './ui/inspector-panel.js';
import { TimelinePanel } from './ui/timeline-panel.js';
import { GraphPanel } from './ui/graph-panel.js';
import { NodePanel } from './ui/node-panel.js';
import { createForgeDemoProject } from './demo/forge-demo.js';

class ForgeStudioApp {
  constructor() {
    this.project = null;
    this.history = new HistoryManager(60);
    this.particles = new ParticleSystemManager();
    this.audio = new ForgeAudioEngine();

    this.glCanvas = document.getElementById('gl-canvas');
    this.overlayCanvas = document.getElementById('overlay-canvas');
    this.canvasFrame = document.getElementById('canvas-frame');
    this.viewportContainer = document.getElementById('viewport-container');

    this.renderer = new ForgeRenderer(this.glCanvas, this.particles);
    this.overlay = new ViewportOverlay(this.overlayCanvas, this);

    this.projectPanel = new ProjectPanel(
      document.getElementById('project-panel-body'),
      document.getElementById('comp-tabs'),
      this
    );
    this.inspectorPanel = new InspectorPanel(
      document.getElementById('inspector-panel-body'),
      document.getElementById('inspector-title'),
      document.getElementById('inspector-badge'),
      this
    );
    this.timelinePanel = new TimelinePanel(document.getElementById('dock-timeline'), this);
    this.graphPanel = new GraphPanel(document.getElementById('dock-graph'), this);
    this.nodePanel = new NodePanel(document.getElementById('dock-nodes'), this);

    this.currentTime = 0;
    this.playing = false;
    this.loopWorkArea = true;
    this.activeTool = 'select';
    this.activeDock = 'timeline';
    this.showGuides = true;
    this.zoomMode = 'fit';
    this.selectedLayerIds = new Set();
    this.activeGraphProp = null;

    this.exportMode = false;
    this._exportFps = 30;
    this._rafId = 0;
    this._lastRafMs = 0;
    this._pendingRender = false;
    this._readyResolve = null;
    this.readyPromise = new Promise((r) => { this._readyResolve = r; });

    this._bindGlobalUI();
    this._bindShortcuts();
    this._setupResizeObserver();
    this._installVideoExportAPI();
  }

  async init() {
    await loadBuiltinFonts();
    this.loadProject(createForgeDemoProject(), true);
    this._fitViewport();
    this.renderFrameNow({ syncInspector: true });
    this._readyResolve(true);
  }

  getActiveComp() {
    if (!this.project) return null;
    return this.project.comps.find(c => c.id === this.project.activeCompId) || this.project.comps[0];
  }

  getPrimarySelectedLayer() {
    const comp = this.getActiveComp();
    if (!comp || this.selectedLayerIds.size === 0) return null;
    const firstId = [...this.selectedLayerIds][0];
    return comp.layers.find(l => l.id === firstId) || null;
  }

  loadProject(proj, isDemo = false) {
    this.stop();
    this.project = proj;
    this.particles.invalidateAll();
    this.history.reset(this.project);
    this.currentTime = 0;
    const comp = this.getActiveComp();
    if (comp) {
      // Pre-select main forged hero block in demo (or first layer if any)
      const hero = comp.layers.find(l => l.id === 'ly_hero_3d') || comp.layers[0];
      this.selectedLayerIds = hero ? new Set([hero.id]) : new Set();
      this.activeGraphProp = hero
        ? { layerId: hero.id, propPath: hero.type === 'geo3d' ? 'geo3d.extrudeDepth' : 'transform.position' }
        : null;
    } else {
      this.selectedLayerIds = new Set();
      this.activeGraphProp = null;
    }
    this._updateHeaderBadges();
    this._fullUIRefresh();
    this._fitViewport();
    this.renderFrameNow({ syncInspector: true });
    this.toast(isDemo ? '已载入 15 秒「锻字」示例工程' : '工程已载入');
  }

  setActiveComp(compId) {
    if (!this.project) return;
    const target = this.project.comps.find(c => c.id === compId);
    if (!target) return;
    this.stop();
    this.project.activeCompId = target.id;
    this.currentTime = clamp(this.currentTime, 0, target.duration);
    this.selectedLayerIds = target.layers[0] ? new Set([target.layers[0].id]) : new Set();
    this._fullUIRefresh();
    this._fitViewport();
    this.renderFrameNow({ syncInspector: true });
  }

  setActiveGraphProp(layerId, propPath) {
    this.activeGraphProp = { layerId, propPath };
    if (this.activeDock === 'graph') this.graphPanel.renderSidebar();
  }

  onSelectionChanged() {
    this.inspectorPanel.render();
    this.timelinePanel.renderList();
    if (this.activeDock === 'graph') this.graphPanel.renderSidebar();
    this.renderFrameNow();
  }

  commitMutation(label = '') {
    if (!this.project) return;
    this.history.push(this.project, label);
    this.particles.invalidateAll();
    this._updateHeaderBadges();
    this._fullUIRefresh();
    this.renderFrameNow({ syncInspector: true });
    if (label) this.toast(label);
  }

  undo() {
    const prev = this.history.undo();
    if (!prev) return;
    this.project = prev;
    this.particles.invalidateAll();
    this._sanitizeSelection();
    this._updateHeaderBadges();
    this._fullUIRefresh();
    this.renderFrameNow({ syncInspector: true });
    this.toast('已撤销');
  }

  redo() {
    const next = this.history.redo();
    if (!next) return;
    this.project = next;
    this.particles.invalidateAll();
    this._sanitizeSelection();
    this._updateHeaderBadges();
    this._fullUIRefresh();
    this.renderFrameNow({ syncInspector: true });
    this.toast('已重做');
  }

  _sanitizeSelection() {
    const comp = this.getActiveComp();
    if (!comp) { this.selectedLayerIds.clear(); return; }
    const ids = new Set(comp.layers.map(l => l.id));
    this.selectedLayerIds = new Set([...this.selectedLayerIds].filter(id => ids.has(id)));
  }

  seek(t) {
    const comp = this.getActiveComp();
    if (!comp) return;
    this.currentTime = clamp(t, 0, comp.duration);
    this.renderFrameNow({ syncInspector: true });
  }

  play() {
    if (this.exportMode) return;
    const comp = this.getActiveComp();
    if (!comp) return;
    this.audio.unlock();
    if (this.currentTime >= comp.workEnd - 0.01) {
      this.currentTime = comp.workStart;
    }
    this.playing = true;
    this._lastRafMs = performance.now();
    this._updatePlayBtn();
    const tick = (now) => {
      if (!this.playing || this.exportMode) return;
      const dt = clamp((now - this._lastRafMs) / 1000, 0, 0.08);
      this._lastRafMs = now;
      const prevT = this.currentTime;
      let nextT = prevT + dt;
      if (this.loopWorkArea) {
        if (nextT >= comp.workEnd) {
          this.audio.stopAll();
          nextT = comp.workStart + (nextT - comp.workEnd) % Math.max(0.1, comp.workEnd - comp.workStart);
        }
      } else if (nextT >= comp.duration) {
        this.currentTime = comp.duration;
        this.renderFrameNow({ syncInspector: true });
        this.stop();
        return;
      }
      this.currentTime = nextT;
      this.audio.syncPlayback(comp, prevT, nextT);
      this.renderFrameNow({ syncInspector: true });
      this._rafId = requestAnimationFrame(tick);
    };
    this._rafId = requestAnimationFrame(tick);
  }

  stop() {
    this.playing = false;
    if (this._rafId) cancelAnimationFrame(this._rafId);
    this._rafId = 0;
    this.audio.stopAll();
    this._updatePlayBtn();
  }

  togglePlay() {
    if (this.playing) this.stop();
    else this.play();
  }

  requestRender(opts = {}) {
    if (opts.invalidateSim) {
      this.history.revision++;
      this.particles.invalidateAll();
    }
    if (this._pendingRender) return;
    this._pendingRender = true;
    requestAnimationFrame(() => {
      this._pendingRender = false;
      this.renderFrameNow(opts);
    });
  }

  renderFrameNow(opts = {}) {
    const comp = this.getActiveComp();
    if (!comp) return;
    const t = this.currentTime;

    this.renderer.render(this.project, comp, t, this.history.revision, {
      disableMotionBlur: opts.disableMotionBlur,
    });
    const cam = this.renderer.getLastCameraState();
    this.overlay.draw(comp, t, cam);

    // Sync timecode, phase badge, audio meter, active dock view, and live inspector readouts!
    this._updateTimeDisplay(comp, t);
    this.timelinePanel.drawCanvas();
    if (this.activeDock === 'graph') this.graphPanel.draw();
    if (this.activeDock === 'nodes') {
      this.nodePanel.draw();
      if (opts.syncInspector) this.nodePanel.renderProps();
    }
    if (opts.syncInspector) {
      this.inspectorPanel.syncLiveValues();
    }
  }

  _updateTimeDisplay(comp, t) {
    const fps = comp.fps || 30;
    const frame = Math.round(t * fps);
    const totalFrames = Math.round(comp.duration * fps);
    const mins = Math.floor(t / 60);
    const secs = Math.floor(t % 60);
    const fRem = Math.floor((t - Math.floor(t)) * fps);
    const pad = (n) => String(n).padStart(2, '0');
    document.getElementById('timecode-display').textContent = `${pad(mins)}:${pad(secs)}:${pad(fRem)}`;
    document.getElementById('frame-display').textContent = `${t.toFixed(2)}s · F${frame} / ${totalFrames}`;

    // Phase pill (reflects 4 stages of 「锻字」 smoothly)
    const phaseEl = document.getElementById('phase-pill');
    if (comp.id === 'comp_main') {
      if (t < 3.45) phaseEl.textContent = '阶段一 · 写成';
      else if (t < 6.75) phaseEl.textContent = '阶段二 · 成块';
      else if (t < 11.2) phaseEl.textContent = '阶段三 · 锻打';
      else phaseEl.textContent = '阶段四 · 冷却定型';
    } else {
      phaseEl.textContent = `${comp.width}×${comp.height} · ${fps}fps`;
    }

    // Deterministic audio level meter across all active audio layers
    let peak = 0;
    for (const l of comp.layers) {
      if (l.type === 'audio') peak = Math.max(peak, evaluateAudioLayerAmplitude(comp, l, t));
    }
    const meter = document.getElementById('audio-meter-fill');
    if (meter) meter.style.inlineSize = `${Math.round(clamp(peak, 0, 1) * 100)}%`;
  }

  _updatePlayBtn() {
    const b = document.getElementById('btn-play');
    if (b) {
      b.textContent = this.playing ? '❚❚ 暂停' : '▶ 播放';
      b.classList.toggle('active', this.playing);
    }
  }

  _updateHeaderBadges() {
    const comp = this.getActiveComp();
    const titleEl = document.getElementById('project-title-badge');
    if (titleEl && this.project) titleEl.textContent = this.project.name;
    document.getElementById('btn-undo').disabled = !this.history.canUndo();
    document.getElementById('btn-redo').disabled = !this.history.canRedo();
    const mbBtn = document.getElementById('btn-toggle-mblur');
    if (mbBtn && comp) mbBtn.classList.toggle('active', !!comp.motionBlur);
  }

  _fullUIRefresh() {
    this.projectPanel.render();
    this.inspectorPanel.render();
    this.timelinePanel.renderList();
    this._refreshDockToolbar();
    if (this.activeDock === 'graph') this.graphPanel.renderSidebar();
    if (this.activeDock === 'nodes') {
      this.nodePanel.draw();
      this.nodePanel.renderProps();
    }
  }

  _refreshDockToolbar() {
    const toolsEl = document.getElementById('dock-contextual-tools');
    if (!toolsEl) return;
    if (this.activeDock === 'timeline') this.timelinePanel.renderToolbar(toolsEl);
    else if (this.activeDock === 'graph') this.graphPanel.renderToolbar(toolsEl);
    else if (this.activeDock === 'nodes') this.nodePanel.renderToolbar(toolsEl);
  }

  switchDock(dockName) {
    this.activeDock = dockName;
    document.querySelectorAll('.dock-tab').forEach(b => b.classList.toggle('active', b.dataset.dock === dockName));
    document.querySelectorAll('.dock-view').forEach(v => v.classList.toggle('active', v.id === `dock-${dockName}`));
    this._refreshDockToolbar();
    if (dockName === 'timeline') this.timelinePanel.drawCanvas();
    else if (dockName === 'graph') this.graphPanel.renderSidebar();
    else if (dockName === 'nodes') { this.nodePanel.draw(); this.nodePanel.renderProps(); }
  }

  setTool(tool) {
    this.activeTool = tool;
    document.querySelectorAll('.tool-btn').forEach(b => b.classList.toggle('active', b.dataset.tool === tool));
    this.renderFrameNow();
  }

  addLayerFromSpec(spec) {
    const comp = this.getActiveComp();
    if (!comp || !spec) return;
    const [type, sub] = spec.split(':');
    let layer;
    if (type === 'shape') {
      layer = createLayer('shape', comp, {
        items: [createShapeItem(sub || 'rect')],
        name: sub === 'ellipse' ? '椭圆形状' : sub === 'path' ? '贝塞尔路径' : '矩形形状',
      });
    } else if (type === 'text') {
      layer = createLayer('text', comp, { content: '锻字', fontSize: 180, name: '新文字' });
    } else if (type === 'geo3d') {
      const srcTxt = comp.layers.find(l => l.type === 'text' || l.type === 'shape');
      layer = createLayer('geo3d', comp, {
        sourceType: sub || 'box',
        sourceLayerId: sub === 'layer' ? (srcTxt?.id || null) : null,
        name: sub === 'layer' ? '三维挤出实体' : sub === 'sphere' ? '三维球体' : sub === 'plane' ? '三维平面' : '三维立方体',
        boxSize: sub === 'plane' ? [600, 10, 600] : [180, 180, 180],
      });
    } else if (type === 'field') {
      layer = createLayer('field', comp, {
        fieldType: sub || 'falloff',
        name: sub === 'noise' ? '噪声湍流场' : sub === 'vortex' ? '旋涡场' : '距离衰减场',
      });
    } else if (type === 'light') {
      layer = createLayer('light', comp, {
        lightType: sub || 'point',
        name: sub === 'directional' ? '平行光' : '点光源',
        x: comp.width * 0.35, y: comp.height * 0.2, z: -420,
      });
    } else {
      layer = createLayer(type, comp);
    }
    comp.layers.unshift(layer);
    this.selectedLayerIds = new Set([layer.id]);
    this.commitMutation(`创建图层 ${layer.name}`);
  }

  precomposeSelected() {
    const comp = this.getActiveComp();
    if (!comp || this.selectedLayerIds.size === 0) {
      this.toast('请先选择至少一个图层再预合成');
      return;
    }
    const res = precomposeLayersInPlace(this.project, comp, [...this.selectedLayerIds]);
    if (res) {
      this.selectedLayerIds = new Set([res.preLayer.id]);
      this.commitMutation(`原位预合成 → ${res.subComp.name}`);
    }
  }

  deleteSelectedLayers() {
    const comp = this.getActiveComp();
    if (!comp || this.selectedLayerIds.size === 0) return;
    comp.layers = comp.layers.filter(l => !this.selectedLayerIds.has(l.id));
    this.selectedLayerIds.clear();
    this.commitMutation('删除所选图层');
  }

  duplicateSelectedLayers() {
    const comp = this.getActiveComp();
    if (!comp || this.selectedLayerIds.size === 0) return;
    const newIds = new Set();
    for (const id of [...this.selectedLayerIds]) {
      const idx = comp.layers.findIndex(l => l.id === id);
      if (idx < 0) continue;
      const copy = cloneVal(comp.layers[idx]);
      copy.id = nextId(copy.type);
      copy.name += ' 副本';
      comp.layers.splice(idx, 0, copy);
      newIds.add(copy.id);
    }
    this.selectedLayerIds = newIds;
    this.commitMutation('复制所选图层');
  }

  toast(msg) {
    const el = document.getElementById('status-toast');
    if (el) el.textContent = msg;
  }

  _fitViewport() {
    const comp = this.getActiveComp();
    if (!comp || !this.viewportContainer) return;
    const rect = this.viewportContainer.getBoundingClientRect();
    const availW = Math.max(160, rect.width - 16);
    const availH = Math.max(90, rect.height - 16);
    const aspect = comp.width / Math.max(1, comp.height);

    let cssW, cssH;
    if (this.zoomMode === 'fit') {
      if (availW / availH > aspect) {
        cssH = availH;
        cssW = cssH * aspect;
      } else {
        cssW = availW;
        cssH = cssW / aspect;
      }
    } else {
      const z = Number(this.zoomMode) || 1;
      cssW = comp.width * z;
      cssH = comp.height * z;
    }

    this.canvasFrame.style.width = `${Math.floor(cssW)}px`;
    this.canvasFrame.style.height = `${Math.floor(cssH)}px`;

    // Render backing buffer matches actual CSS pixels * DPR (capped to comp size or up to 3840x2160 during high-res export!)
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const backW = clamp(Math.round(cssW * dpr), 320, 3840);
    const backH = clamp(Math.round(backW / aspect), 180, 2160);
    if (this.glCanvas.width !== backW || this.glCanvas.height !== backH) {
      this.glCanvas.width = backW;
      this.glCanvas.height = backH;
      this.overlayCanvas.width = backW;
      this.overlayCanvas.height = backH;
    }
  }

  _setupResizeObserver() {
    let lastKey = '';
    const ro = new ResizeObserver(() => {
      if (this.exportMode) return;
      const vr = this.viewportContainer.getBoundingClientRect();
      const dr = document.querySelector('.bottom-dock').getBoundingClientRect();
      const key = `${Math.round(vr.width)}x${Math.round(vr.height)}|${Math.round(dr.width)}x${Math.round(dr.height)}`;
      if (key === lastKey) return;
      lastKey = key;
      this._fitViewport();
      this.requestRender();
    });
    ro.observe(this.viewportContainer);
    ro.observe(document.querySelector('.bottom-dock'));
  }

  _bindGlobalUI() {
    document.querySelectorAll('.tool-btn').forEach(btn => {
      btn.addEventListener('click', () => this.setTool(btn.dataset.tool));
    });

    document.getElementById('add-layer-select').addEventListener('change', (e) => {
      if (e.target.value) this.addLayerFromSpec(e.target.value);
      e.target.value = '';
    });

    document.getElementById('btn-precomp').addEventListener('click', () => this.precomposeSelected());
    document.getElementById('btn-undo').addEventListener('click', () => this.undo());
    document.getElementById('btn-redo').addEventListener('click', () => this.redo());

    document.getElementById('btn-toggle-guides').addEventListener('click', (e) => {
      this.showGuides = !this.showGuides;
      e.currentTarget.classList.toggle('active', this.showGuides);
      this.renderFrameNow();
    });
    document.getElementById('btn-toggle-mblur').addEventListener('click', () => {
      const comp = this.getActiveComp();
      if (!comp) return;
      comp.motionBlur = !comp.motionBlur;
      this.commitMutation(comp.motionBlur ? '开启运动模糊' : '关闭运动模糊');
    });

    document.getElementById('btn-new-empty').addEventListener('click', () => {
      this.loadProject(createEmptyProject('新建空白工程'), false);
    });
    document.getElementById('btn-load-demo').addEventListener('click', () => {
      this.loadProject(createForgeDemoProject(), true);
    });
    document.getElementById('btn-new-comp').addEventListener('click', () => {
      const c = createComp({ name: `合成 ${this.project.comps.length + 1}`, duration: 10, workEnd: 10 });
      this.project.comps.push(c);
      this.project.activeCompId = c.id;
      this.commitMutation(`新建合成 ${c.name}`);
    });

    document.getElementById('btn-save-proj').addEventListener('click', () => {
      const blob = new Blob([serializeProject(this.project)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(this.project.name || 'project').replace(/[^\w\u4e00-\u9fa5-]+/g, '_')}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      this.toast('工程 JSON 已保存');
    });

    const fileInput = document.getElementById('file-open-input');
    document.getElementById('btn-open-proj').addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const proj = deserializeProject(text);
        this.loadProject(proj, false);
      } catch (err) {
        this.toast(`打开失败: ${err.message}`);
      }
      fileInput.value = '';
    });

    document.getElementById('viewport-zoom').addEventListener('change', (e) => {
      this.zoomMode = e.target.value;
      this._fitViewport();
      this.renderFrameNow();
    });

    // Transport Controls
    document.getElementById('btn-play').addEventListener('click', () => this.togglePlay());
    document.getElementById('btn-jump-start').addEventListener('click', () => this.seek(0));
    document.getElementById('btn-prev-frame').addEventListener('click', () => {
      const fps = this.getActiveComp()?.fps || 30;
      this.seek(this.currentTime - 1 / fps);
    });
    document.getElementById('btn-next-frame').addEventListener('click', () => {
      const fps = this.getActiveComp()?.fps || 30;
      this.seek(this.currentTime + 1 / fps);
    });
    document.getElementById('btn-prev-kf').addEventListener('click', () => {
      const kt = findAdjacentKeyframeTime(this.getActiveComp(), this.currentTime, -1);
      if (kt !== null) this.seek(kt);
    });
    document.getElementById('btn-next-kf').addEventListener('click', () => {
      const kt = findAdjacentKeyframeTime(this.getActiveComp(), this.currentTime, 1);
      if (kt !== null) this.seek(kt);
    });
    document.getElementById('btn-loop').addEventListener('click', (e) => {
      this.loopWorkArea = !this.loopWorkArea;
      e.currentTarget.classList.toggle('active', this.loopWorkArea);
    });
    document.getElementById('btn-mute').addEventListener('click', (e) => {
      this.audio.unlock();
      this.audio.setMuted(!this.audio.muted);
      e.currentTarget.textContent = this.audio.muted ? '🔇' : '🔊';
    });

    // Bottom Dock Tabs
    document.querySelectorAll('.dock-tab').forEach(tab => {
      tab.addEventListener('click', () => this.switchDock(tab.dataset.dock));
    });

    // Unlock audio cleanly on first interaction anywhere
    const unlockOnce = () => {
      this.audio.unlock();
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce);
    window.addEventListener('keydown', unlockOnce);
  }

  _bindShortcuts() {
    window.addEventListener('keydown', (e) => {
      // NEVER hijack shortcuts while typing in text inputs, textareas, selects, or contenteditable!
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) {
        return;
      }
      if (this.exportMode) return;

      const ctrl = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (e.code === 'Space') {
        e.preventDefault();
        this.togglePlay();
      } else if (e.key === 'F9') {
        e.preventDefault();
        if (this.activeDock === 'graph') this.graphPanel._setSelectedKfType('bezier');
        else this.timelinePanel.applyEasyEaseSelected();
      } else if (ctrl && e.shiftKey && key === 'c') {
        e.preventDefault();
        this.precomposeSelected();
      } else if (ctrl && !e.shiftKey && key === 'z') {
        e.preventDefault();
        this.undo();
      } else if ((ctrl && e.shiftKey && key === 'z') || (ctrl && key === 'y')) {
        e.preventDefault();
        this.redo();
      } else if (ctrl && key === 'd') {
        e.preventDefault();
        this.duplicateSelectedLayers();
      } else if (ctrl && key === 'c') {
        if (this.timelinePanel.copySelectedKeyframes()) e.preventDefault();
      } else if (ctrl && key === 'v') {
        if (this.timelinePanel.pasteKeyframesAt(this.currentTime)) e.preventDefault();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        if (this.activeDock === 'nodes' && this.nodePanel.selectedNodeIds.size > 0) {
          this.nodePanel.deleteSelected();
        } else if (!this.timelinePanel.deleteSelectedKeyframes()) {
          this.deleteSelectedLayers();
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        const fps = this.getActiveComp()?.fps || 30;
        this.seek(this.currentTime - (e.shiftKey ? 10 : 1) / fps);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        const fps = this.getActiveComp()?.fps || 30;
        this.seek(this.currentTime + (e.shiftKey ? 10 : 1) / fps);
      } else if (key === 'j') {
        const kt = findAdjacentKeyframeTime(this.getActiveComp(), this.currentTime, -1);
        if (kt !== null) this.seek(kt);
      } else if (key === 'k') {
        const kt = findAdjacentKeyframeTime(this.getActiveComp(), this.currentTime, 1);
        if (kt !== null) this.seek(kt);
      } else if (e.key === 'Home') {
        this.seek(0);
      } else if (!ctrl && key === 'v') {
        this.setTool('select');
      } else if (!ctrl && key === 'w') {
        this.setTool('rotate');
      } else if (!ctrl && key === 'y') {
        this.setTool('anchor');
      } else if (!ctrl && ['p', 's', 'r', 't', 'a'].includes(key)) {
        // AE shortcut: expand selected layer's animated properties in timeline
        const l = this.getPrimarySelectedLayer();
        if (l) {
          l.expanded = !l.expanded;
          this.timelinePanel.renderList();
        }
      }
    });
  }

  // Section 4.2 Exact Fixed Frame-by-Frame Export Interface
  _installVideoExportAPI() {
    const app = this;
    window.videoExport = {
      runs: ['demo'],
      async begin(runId = 'demo', opts = {}) {
        await app.readyPromise;
        const fps = Math.max(1, Number(opts?.fps) || 30);
        app.stop();
        app.exportMode = true;
        app.audio.exportMode = true;
        app.audio.stopAll();
        app._exportFps = fps;

        // Ensure clean 15s demo loaded on Main Comp with Timeline open so canvas + playhead + inspector sync visibly!
        if (!app.project || app.project.activeCompId !== 'comp_main') {
          app.loadProject(createForgeDemoProject(), true);
        }
        app.switchDock('timeline');
        app.currentTime = 0;
        app._fitViewport();
        app.renderFrameNow({ syncInspector: true });
        app.renderer.gl.finish();
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));

        const comp = app.getActiveComp();
        return { frames: Math.round((comp?.duration || 15) * fps) };
      },

      async frame(i) {
        const comp = app.getActiveComp();
        const fps = app._exportFps || 30;
        const t = clamp(i / fps, 0, comp?.duration || 15);
        app.currentTime = t;
        app._fitViewport();
        app.renderFrameNow({ syncInspector: true });
        app.renderer.gl.finish();
        await new Promise(r => requestAnimationFrame(r));
      },

      end() {
        app.exportMode = false;
        app.audio.exportMode = false;
        app._fitViewport();
        app.renderFrameNow({ syncInspector: true });
      },
    };
    // Expose studio handle for automated verification & power users
    window.__forgeApp = app;
  }
}

const app = new ForgeStudioApp();
app.init().catch(err => console.error('ForgeStudio init failed:', err));
