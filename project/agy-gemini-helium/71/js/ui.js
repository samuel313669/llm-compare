// ui.js — Complete interactive controller for ForgeAE
//         Canvas gizmos/direct editing, Project/Inspector/FX/Expressions, Timeline,
//         Curve Editor (value & spatial speed), Procedural Node Graph, Shortcuts & Precompose
import {
  uid, deepClone, clamp, lerp, deg2rad, rad2deg, hexToRgb, m4, v3,
  LAYER_TYPE_META, createComp, createLayer, makeProp, makeKf,
  getComp, getLayer, UndoStack, formatTimecode,
} from './core.js';
import {
  evalProp, evalPropKeyframes, evalPropSpeed, setPropValue, togglePropStopwatch,
  applyEasyEase, evalLayerWorldMatrix, evalLayerParentMatrix, evalCameraState,
  reparentLayerPreserveTransform, moveAnchorPreservePosition,
  listLayerAnimProps, getPropByPath, sortKeyframes, copyKeyframes,
} from './anim.js';
import { PORT_TYPES, NODE_DEFS, createNode, connectNodes, disconnectInput, duplicateNode, encapsulateGroup, evaluateNodeGraph } from './nodes.js';
import { evalAudioLayersAt, computeAudioWaveform, AudioEngine } from './audio.js';
import { projectWorldToScreen, screenToWorldRay } from './renderer.js';
import { makeRectContours, makeEllipseContours } from './geometry.js';
import { buildForgeDemoProject } from './demo.js';

function el(id) { return document.getElementById(id); }

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function showToast(msg, dur = 2200) {
  const t = el('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(showToast._tm);
  showToast._tm = setTimeout(() => t.classList.add('hidden'), dur);
}

function stageNameForTime(t) {
  if (t < 3.4) return '一 · 写成';
  if (t < 6.8) return '二 · 成块';
  if (t < 11.2) return '三 · 锻打';
  return '四 · 冷却';
}

export class EditorUI {
  constructor(renderer) {
    this.renderer = renderer;
    this.audio = new AudioEngine();
    this.undo = new UndoStack(50);

    this.project = buildForgeDemoProject();
    this.currentTime = 0;
    this.isPlaying = false;
    this.loop = true;
    this.snap = true;
    this.exportMode = false;
    this.tool = 'select';
    this.dockTab = 'timeline';
    this.curveMode = 'value'; // value | speed
    this.selectedLayerId = 'layer_hero';
    this.selectedPropPath = 'data.extrudeDepth';
    this.selectedKfKeys = new Set(); // "layerId|propPath|kfId"
    this.kfClipboard = [];
    this.selectedNodeIds = new Set(['nd_deform']);
    this.cameraOverride = null;
    this.orbit = { yaw: -0.25, pitch: 0.22, dist: 6.8, target: [0, 0.08, 0] };
    this.tlZoom = 1;
    this._rafId = null;
    this._lastFrameMs = 0;
    this._lastRenderTime = -1;
    this._wireDrag = null;
    this._nodeDrag = null;
    this._marqueeStart = null;
    this._canvasDrag = null;

    this._bindTopbar();
    this._bindViewport();
    this._bindDock();
    this._bindKeyboard();

    this.refreshAll();
    this.renderFrame();
  }

  get comp() { return getComp(this.project, this.project.activeCompId); }
  get selLayer() { return getLayer(this.comp, this.selectedLayerId); }

  pushUndo(tag = null) {
    this.undo.push(this.project, tag);
    this._updateUndoBtns();
  }

  _updateUndoBtns() {
    el('btnUndo').disabled = !this.undo.canUndo();
    el('btnRedo').disabled = !this.undo.canRedo();
  }

  loadProject(proj, msg = '已载入工程') {
    this.stopPlay();
    this.project = proj;
    this.renderer.invalidateCaches();
    this.undo.clear();
    this._updateUndoBtns();
    this.cameraOverride = null;
    this.currentTime = 0;
    const hero = this.comp.layers.find(l => l.id === 'layer_hero') || this.comp.layers[0];
    this.selectedLayerId = hero?.id || null;
    this.selectedPropPath = hero?.type === 'mesh3d' ? 'data.extrudeDepth' : 'transform.position';
    this.selectedKfKeys.clear();
    this.selectedNodeIds.clear();
    if (this.project.nodeGraphs[0]?.nodes[0]) this.selectedNodeIds.add(this.project.nodeGraphs[0].nodes[0].id);
    this.refreshAll();
    this.renderFrame();
    showToast(msg);
  }

  // ---------- Playback Loop ----------
  startPlay() {
    if (this.exportMode) return;
    this.audio.ensureContext();
    this.isPlaying = true;
    this._lastFrameMs = performance.now();
    el('btnPlay').textContent = '⏸';
    el('btnPlay').classList.add('active');
    const tick = (now) => {
      if (!this.isPlaying || this.exportMode) return;
      const dt = Math.min(0.1, (now - this._lastFrameMs) / 1000);
      this._lastFrameMs = now;
      const prev = this.currentTime;
      const comp = this.comp;
      let next = prev + dt;
      if (this.loop) {
        const ws = comp.workStart ?? 0, we = comp.workEnd ?? comp.duration;
        if (next >= we) next = ws + ((next - we) % Math.max(0.1, we - ws));
      } else if (next >= comp.duration) {
        next = comp.duration;
        this.stopPlay();
      }
      this.currentTime = next;
      this.audio.updatePlayback(comp, prev, next, this.isPlaying, this.exportMode);
      this.renderFrame();
      this.updateTimeUI();
      this._rafId = requestAnimationFrame(tick);
    };
    this._rafId = requestAnimationFrame(tick);
  }

  stopPlay() {
    this.isPlaying = false;
    cancelAnimationFrame(this._rafId);
    this._rafId = null;
    el('btnPlay').textContent = '▶';
    el('btnPlay').classList.remove('active');
    this.audio.updatePlayback(this.comp, this.currentTime, this.currentTime, false, this.exportMode);
  }

  togglePlay() { this.isPlaying ? this.stopPlay() : this.startPlay(); }

  seekTo(t, skipInspector = false) {
    const comp = this.comp;
    if (this.snap && !this.exportMode && !this.isPlaying) {
      const fd = 1 / (comp.fps || 30);
      t = Math.round(t / fd) * fd;
    }
    this.currentTime = clamp(t, 0, comp.duration);
    this.renderFrame();
    this.updateTimeUI();
    if (!skipInspector) {
      this._syncInspectorValuesLive();
      if (this.dockTab === 'curve') this.drawCurveEditor();
      if (this.dockTab === 'nodes') this.renderNodeGraph();
    }
  }

  renderFrame() {
    const comp = this.comp;
    if (!comp) return;
    const frameEl = el('canvasFrame');
    const glCanvas = el('glCanvas');
    const rect = frameEl.getBoundingClientRect();
    const w = Math.max(320, Math.round(rect.width || 720));
    const h = Math.max(180, Math.round(rect.height || 405));

    this.renderer.render(this.project, comp, this.currentTime, {
      width: w,
      height: h,
      exportMode: this.exportMode,
      cameraOverride: this.cameraOverride,
    });
    this._renderGizmos(w, h);
    el('emptyStateHint').classList.toggle('hidden', comp.layers.length > 0);
    this._lastRenderTime = this.currentTime;

    const aud = evalAudioLayersAt(comp, this.currentTime);
    const pct = clamp(Math.round(aud.totalEnergy * 100), 0, 100);
    el('audioMeterBar').style.width = `${pct}%`;
    el('perfReadout').textContent = `粒子 ${this.renderer.lastSceneInfo.particleCount || 0} · 音频 ${pct}%`;
    el('stageBadge').textContent = stageNameForTime(this.currentTime);
    void glCanvas;
  }

  // ---------- Crisp Overlay Gizmos (Shared exact projection!) ----------
  _renderGizmos(w, h) {
    const gc = el('gizmoCanvas');
    const dpr = this.exportMode ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    const gw = Math.round(w * dpr), gh = Math.round(h * dpr);
    if (gc.width !== gw || gc.height !== gh) { gc.width = gw; gc.height = gh; }
    const ctx = gc.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const settings = this.project.settings || {};
    if (!settings.showGizmos && !settings.showPaths && !settings.showFields) return;
    const comp = this.comp;
    const info = this.renderer.lastSceneInfo;
    if (!info?.vpMat) return;
    const vp = info.vpMat;
    const t = this.currentTime;

    // Draw spatial field ranges
    if (settings.showFields) {
      for (const f of info.fields || []) {
        const sc = projectWorldToScreen(f._pos, vp, w, h);
        if (!sc) continue;
        const edge = projectWorldToScreen([f._pos[0] + f._radius, f._pos[1], f._pos[2]], vp, w, h);
        const radPx = edge ? Math.max(10, Math.hypot(edge.x - sc.x, edge.y - sc.y)) : 28;
        ctx.save();
        ctx.strokeStyle = Math.abs(f._strength) > 0.05 ? 'rgba(167,139,250,0.42)' : 'rgba(167,139,250,0.16)';
        ctx.lineWidth = 1.0;
        ctx.setLineDash([4, 5]);
        ctx.beginPath();
        ctx.arc(sc.x, sc.y, radPx, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#c4b5fd';
        ctx.beginPath();
        ctx.arc(sc.x, sc.y, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Draw light & camera icons
    if (settings.showGizmos && !this.exportMode) {
      for (const l of comp.layers) {
        if (!l.visible || (l.type !== 'light' && l.type !== 'camera')) continue;
        if (l.type === 'camera' && !this.cameraOverride) continue; // hide active cam when looking through it
        const wm = evalLayerWorldMatrix(comp, l, t);
        const sc = projectWorldToScreen(m4.transformPoint(wm, [0, 0, 0]), vp, w, h);
        if (!sc) continue;
        ctx.save();
        ctx.strokeStyle = l.type === 'light' ? '#fde047' : '#fb7185';
        ctx.fillStyle = l.id === this.selectedLayerId ? '#ff8133' : (l.type === 'light' ? 'rgba(253,224,71,0.85)' : 'rgba(251,113,133,0.85)');
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(sc.x, sc.y, 6, 0, Math.PI * 2); ctx.stroke();
        ctx.font = '10px sans-serif'; ctx.fillText(l.type === 'light' ? '☼' : '◈', sc.x - 4, sc.y + 3.5);
        ctx.restore();
      }
    }

    const sel = this.selLayer;
    if (!sel || !sel.visible || this.exportMode) return;

    // Spatial motion path of selected layer
    if (settings.showPaths && sel.transform.position?.keyframes?.length >= 2) {
      const pMat = evalLayerParentMatrix(comp, sel, t);
      const kfs = [...sel.transform.position.keyframes].sort((a, b) => a.t - b.t);
      ctx.save();
      if (sel.is3d) {
        ctx.strokeStyle = 'rgba(77,166,255,0.65)';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        let started = false;
        const steps = 48;
        for (let i = 0; i <= steps; i++) {
          const st = lerp(kfs[0].t, kfs[kfs.length - 1].t, i / steps);
          const lp = evalPropKeyframes(sel.transform.position, st);
          const wp = m4.transformPoint(pMat, lp);
          const sp = projectWorldToScreen(wp, vp, w, h);
          if (sp) { if (!started) { ctx.moveTo(sp.x, sp.y); started = true; } else ctx.lineTo(sp.x, sp.y); }
        }
        ctx.stroke();
        ctx.setLineDash([]);
        for (const k of kfs) {
          const sp = projectWorldToScreen(m4.transformPoint(pMat, k.v), vp, w, h);
          if (sp) {
            ctx.fillStyle = Math.abs(k.t - t) < 0.05 ? '#ff8133' : '#4da6ff';
            ctx.fillRect(sp.x - 3, sp.y - 3, 6, 6);
          }
        }
      }
      ctx.restore();
    }

    // Selected layer gizmo (3D axes or 2D bounding box)
    if (settings.showGizmos) {
      const wm = evalLayerWorldMatrix(comp, sel, t);
      if (sel.is3d) {
        const o = projectWorldToScreen(m4.transformPoint(wm, [0, 0, 0]), vp, w, h);
        const axX = projectWorldToScreen(m4.transformPoint(wm, [1.1, 0, 0]), vp, w, h);
        const axY = projectWorldToScreen(m4.transformPoint(wm, [0, 1.1, 0]), vp, w, h);
        const axZ = projectWorldToScreen(m4.transformPoint(wm, [0, 0, 1.1]), vp, w, h);
        if (o) {
          const drawAxis = (end, color, lbl) => {
            if (!end) return;
            ctx.save();
            ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.lineTo(end.x, end.y); ctx.stroke();
            ctx.beginPath(); ctx.arc(end.x, end.y, 3.5, 0, Math.PI * 2); ctx.fill();
            ctx.font = 'bold 10px monospace'; ctx.fillText(lbl, end.x + 5, end.y + 3);
            ctx.restore();
          };
          drawAxis(axX, '#f87171', 'X');
          drawAxis(axY, '#34d399', 'Y');
          drawAxis(axZ, '#60a5fa', 'Z');
          ctx.fillStyle = '#ff8133';
          ctx.beginPath(); ctx.arc(o.x, o.y, 4, 0, Math.PI * 2); ctx.fill();
        }
      } else {
        // 2D screen-space crosshair & anchor
        const sx = w / comp.width, sy = h / comp.height;
        const px = (comp.width * 0.5 + wm[12]) * sx;
        const py = (comp.height * 0.5 + wm[13]) * sy;
        ctx.save();
        ctx.strokeStyle = '#ff8133';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(px - 36, py - 24, 72, 48);
        ctx.beginPath(); ctx.arc(px, py, 5, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(px - 9, py); ctx.lineTo(px + 9, py); ctx.moveTo(px, py - 9); ctx.lineTo(px, py + 9); ctx.stroke();
        ctx.restore();
      }
    }
  }

  // ---------- Refresh All Views ----------
  refreshAll() {
    this.renderLeftPanel();
    this.renderInspector();
    this.renderFXPane();
    this.renderExprPane();
    this.renderMarkerJumps();
    this.renderTimeline();
    this.updateTimeUI();
    if (this.dockTab === 'curve') this.drawCurveEditor();
    if (this.dockTab === 'nodes') this.renderNodeGraph();
    this._updateUndoBtns();
    el('vpCompLabel').textContent = this.comp?.name || '无合成';
    el('vpResLabel').textContent = `${this.comp?.width || 1280}×${this.comp?.height || 720}`;
    el('vpCamMode').textContent = this.cameraOverride ? '自由环绕视角' : '主摄像机';
    el('togMB').classList.toggle('active', !!this.comp?.motionBlur);
    el('togGrid').classList.toggle('active', this.project.settings?.showGrid !== false);
    el('togGizmos').classList.toggle('active', this.project.settings?.showGizmos !== false);
    el('togPaths').classList.toggle('active', this.project.settings?.showPaths !== false);
    el('togFields').classList.toggle('active', this.project.settings?.showFields !== false);
  }

  updateTimeUI() {
    const comp = this.comp;
    if (!comp) return;
    el('timecode').textContent = formatTimecode(this.currentTime, comp.fps || 30);
    el('timeSec').textContent = `${this.currentTime.toFixed(2)}s / ${comp.duration.toFixed(1)}s`;
    const wrap = el('tlTracksWrap');
    const trackW = Math.max(400, (wrap.clientWidth || 700) * this.tlZoom);
    const x = (this.currentTime / (comp.duration || 1)) * trackW;
    el('tlPlayhead').style.left = `${x}px`;
  }

  // ---------- Topbar Bindings ----------
  _bindTopbar() {
    el('btnNewProj').onclick = () => {
      const nc = createComp('主合成', { duration: 15, fps: 30 });
      this.loadProject({
        version: 1, name: '空工程', activeCompId: nc.id, comps: [nc],
        nodeGraphs: [{ id: 'ng_main', name: '几何节点图', nodes: [], edges: [], groups: [] }],
        activeNodeGraphId: 'ng_main',
        settings: { showGrid: true, showGizmos: true, showPaths: true, showFields: true, snap: true },
      }, '已新建空工程');
    };
    el('btnLoadDemo').onclick = () => this.loadProject(buildForgeDemoProject(), '已重新载入 15 秒「锻字」示例');
    el('btnSaveProj').onclick = () => {
      const blob = new Blob([JSON.stringify(this.project, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${this.project.name || 'forge-project'}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
      showToast('已导出 JSON 工程文件');
    };
    el('btnOpenProj').onclick = () => el('fileInput').click();
    el('fileInput').onchange = async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      try {
        const data = JSON.parse(await f.text());
        if (!data?.comps?.length) throw new Error('无效工程文件');
        this.loadProject(data, `已打开：${f.name}`);
      } catch (err) {
        showToast(`打开失败：${err.message}`);
      }
      e.target.value = '';
    };
    el('btnUndo').onclick = () => this.doUndo();
    el('btnRedo').onclick = () => this.doRedo();

    document.querySelectorAll('.tool-btn').forEach(btn => {
      btn.onclick = () => {
        this.tool = btn.dataset.tool;
        document.querySelectorAll('.tool-btn').forEach(b => b.classList.toggle('active', b === btn));
        el('statusHint').textContent = this.tool === 'orbit'
          ? '视角模式：拖拽环绕预览，滚轮缩放，点击「复位」回主摄像机'
          : this.tool === 'anchor'
            ? '锚点模式：拖动移动锚点同时保持图层画面位置不变'
            : `当前工具：${btn.textContent} — 可直接拖拽画布选中对象`;
      };
    });

    el('addLayerSelect').onchange = (e) => {
      const type = e.target.value;
      if (!type) return;
      this.addLayerByType(type);
      e.target.value = '';
    };

    el('btnMobileInspector').onclick = () => {
      el('rightPanel').classList.toggle('collapsed-mob');
    };

    document.querySelectorAll('[data-left]').forEach(btn => {
      btn.onclick = () => {
        document.querySelectorAll('[data-left]').forEach(b => b.classList.toggle('active', b === btn));
        el('leftProjectPane').classList.toggle('hidden', btn.dataset.left !== 'project');
        el('leftLayersPane').classList.toggle('hidden', btn.dataset.left !== 'layers');
      };
    });
    document.querySelectorAll('[data-right]').forEach(btn => {
      btn.onclick = () => {
        document.querySelectorAll('[data-right]').forEach(b => b.classList.toggle('active', b === btn));
        el('inspectorBody').classList.toggle('hidden', btn.dataset.right !== 'props');
        el('fxBody').classList.toggle('hidden', btn.dataset.right !== 'fx');
        el('exprBody').classList.toggle('hidden', btn.dataset.right !== 'expr');
      };
    });
    el('btnAddComp').onclick = () => {
      this.pushUndo();
      const nc = createComp(`合成 ${this.project.comps.length + 1}`, { duration: 10, fps: 30 });
      this.project.comps.push(nc);
      this.project.activeCompId = nc.id;
      this.selectedLayerId = null;
      this.refreshAll();
      this.renderFrame();
      showToast(`已新建合成「${nc.name}」`);
    };
    document.querySelectorAll('[data-quick]').forEach(btn => {
      btn.onclick = () => {
        const k = btn.dataset.quick;
        if (k === 'ellipse') this.addLayerByType('shape', { shapeKind: 'ellipse' });
        else this.addLayerByType(k);
      };
    });
  }

  addLayerByType(type, extraData = {}) {
    this.pushUndo();
    const comp = this.comp;
    const meta = LAYER_TYPE_META[type] || LAYER_TYPE_META.shape;
    const count = comp.layers.filter(l => l.type === type).length + 1;
    const opts = { data: { ...extraData } };
    if (type === 'precomp') {
      const other = this.project.comps.find(c => c.id !== comp.id);
      if (other) opts.data.compId = other.id;
    }
    if (type === 'mesh3d') {
      opts.transform = { position: [0, 0.1, 0] };
      opts.data = { source: 'extrude_text', textChar: '铸', material: { baseColor: makeProp('#c8d1dc'), metallic: makeProp(0.9), roughness: makeProp(0.25), emissiveColor: makeProp('#ff7a2f'), emissiveStrength: makeProp(0.15), opacity: makeProp(1), textureStyle: 'brushed' } };
    }
    const nl = createLayer(type, `${meta.label} ${count}`, comp.duration, opts);
    comp.layers.unshift(nl);
    this.selectedLayerId = nl.id;
    this.selectedPropPath = type === 'mesh3d' ? 'data.extrudeDepth' : 'transform.position';
    this.renderer.invalidateCaches();
    this.refreshAll();
    this.renderFrame();
    showToast(`已添加：${nl.name}`);
  }

  doUndo() {
    const snap = this.undo.undo(this.project);
    if (!snap) return;
    this.project = snap;
    this.renderer.invalidateCaches();
    this.refreshAll();
    this.renderFrame();
    showToast('已撤销');
  }

  doRedo() {
    const snap = this.undo.redo(this.project);
    if (!snap) return;
    this.project = snap;
    this.renderer.invalidateCaches();
    this.refreshAll();
    this.renderFrame();
    showToast('已重做');
  }

  // ---------- Viewport Direct Interaction ----------
  _bindViewport() {
    const toggle = (id, key) => {
      el(id).onclick = () => {
        this.project.settings[key] = !this.project.settings[key];
        el(id).classList.toggle('active', !!this.project.settings[key]);
        this.renderFrame();
      };
    };
    toggle('togGrid', 'showGrid');
    toggle('togGizmos', 'showGizmos');
    toggle('togPaths', 'showPaths');
    toggle('togFields', 'showFields');
    el('togMB').onclick = () => {
      this.pushUndo();
      this.comp.motionBlur = !this.comp.motionBlur;
      el('togMB').classList.toggle('active', !!this.comp.motionBlur);
      this.renderFrame();
    };
    el('btnResetView').onclick = () => {
      this.cameraOverride = null;
      el('vpCamMode').textContent = '主摄像机';
      this.renderFrame();
    };

    const gc = el('gizmoCanvas');
    gc.addEventListener('pointerdown', (e) => {
      this.audio.ensureContext();
      const rect = gc.getBoundingClientRect();
      const px = e.clientX - rect.left, py = e.clientY - rect.top;
      if (e.altKey || this.tool === 'orbit') {
        if (!this.cameraOverride) {
          const cam = evalCameraState(this.comp, this.currentTime);
          const diff = v3.sub(cam.eye, cam.target);
          this.orbit.dist = Math.max(2, v3.len(diff));
          this.orbit.yaw = Math.atan2(diff[0], diff[2]);
          this.orbit.pitch = Math.asin(clamp(diff[1] / this.orbit.dist, -0.92, 0.92));
          this.orbit.target = [...cam.target];
        }
        this._canvasDrag = { mode: 'orbit', x: e.clientX, y: e.clientY, yaw0: this.orbit.yaw, pitch0: this.orbit.pitch };
        gc.setPointerCapture(e.pointerId);
        return;
      }

      // 3D Raycast picking on visible optional solids
      const hit = this.renderer.pickLayerAtScreen(px, py, rect.width, rect.height, this.comp);
      if (hit?.layer) {
        this.selectedLayerId = hit.layer.id;
        this.refreshAll();
      }
      const sel = this.selLayer;
      if (sel && !sel.locked) {
        this.pushUndo(`drag_${sel.id}`);
        this._canvasDrag = {
          mode: this.tool,
          x: e.clientX, y: e.clientY,
          layer: sel,
          pos0: [...(evalProp(this.comp, sel, 'transform.position', this.currentTime) || [0, 0, 0])],
          anc0: [...(evalProp(this.comp, sel, 'transform.anchor', this.currentTime) || [0, 0, 0])],
          rot0: Number(evalProp(this.comp, sel, sel.is3d ? 'transform.rotationY' : 'transform.rotation', this.currentTime)) || 0,
          scale0: [...(evalProp(this.comp, sel, 'transform.scale', this.currentTime) || [1, 1, 1])],
        };
        gc.setPointerCapture(e.pointerId);
      }
    });

    gc.addEventListener('pointermove', (e) => {
      const d = this._canvasDrag;
      if (!d) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (d.mode === 'orbit') {
        this.orbit.yaw = d.yaw0 - dx * 0.008;
        this.orbit.pitch = clamp(d.pitch0 + dy * 0.007, -1.2, 1.35);
        this._applyOrbitCam();
        this.renderFrame();
        return;
      }
      const l = d.layer;
      const t = this.currentTime;
      if (d.mode === 'select') {
        const s = l.is3d ? 0.012 : (this.comp.width / (gc.clientWidth || 720));
        setPropValue(l.transform.position, [d.pos0[0] + dx * s, d.pos0[1] + (l.is3d ? -dy * s : dy * s), d.pos0[2] || 0], t);
      } else if (d.mode === 'rotate') {
        const prop = l.is3d ? l.transform.rotationY : l.transform.rotation;
        setPropValue(prop, d.rot0 + dx * 0.6, t);
      } else if (d.mode === 'scale') {
        const f = clamp(1 + dx * 0.008, 0.1, 4.0);
        setPropValue(l.transform.scale, [d.scale0[0] * f, d.scale0[1] * f, (d.scale0[2] ?? 1) * f], t);
      } else if (d.mode === 'anchor') {
        const s = l.is3d ? 0.01 : 1.0;
        moveAnchorPreservePosition(this.comp, l, [d.anc0[0] + dx * s, d.anc0[1] - dy * s, d.anc0[2] || 0], t);
      }
      this.renderFrame();
      this._syncInspectorValuesLive();
    });

    gc.addEventListener('pointerup', () => {
      if (this._canvasDrag) {
        this._canvasDrag = null;
        this.undo.endTransaction();
        this.renderTimeline();
        if (this.dockTab === 'curve') this.drawCurveEditor();
      }
    });

    gc.addEventListener('wheel', (e) => {
      if (this.tool === 'orbit' || e.altKey || this.cameraOverride) {
        e.preventDefault();
        if (!this.cameraOverride) {
          const cam = evalCameraState(this.comp, this.currentTime);
          this.orbit.target = [...cam.target];
          this.orbit.dist = v3.dist(cam.eye, cam.target);
        }
        this.orbit.dist = clamp(this.orbit.dist + e.deltaY * 0.008, 2.2, 18);
        this._applyOrbitCam();
        this.renderFrame();
      }
    }, { passive: false });

    window.addEventListener('resize', () => {
      this.renderFrame();
      this.renderTimeline();
      if (this.dockTab === 'curve') this.drawCurveEditor();
    });
  }

  _applyOrbitCam() {
    const { yaw, pitch, dist, target } = this.orbit;
    const eye = [
      target[0] + Math.cos(pitch) * Math.sin(yaw) * dist,
      target[1] + Math.sin(pitch) * dist,
      target[2] + Math.cos(pitch) * Math.cos(yaw) * dist,
    ];
    this.cameraOverride = { eye, target, fov: 35, focusDistance: dist, aperture: 0, viewMat: m4.lookAt(eye, target, [0, 1, 0]) };
    el('vpCamMode').textContent = '自由环绕视角';
  }

  // ---------- Left Project Panel ----------
  renderLeftPanel() {
    const compList = el('compList');
    compList.innerHTML = '';
    for (const c of this.project.comps) {
      const div = document.createElement('div');
      div.className = `comp-item ${c.id === this.project.activeCompId ? 'active' : ''}`;
      div.innerHTML = `<span>▣ ${esc(c.name)}</span><span class="comp-meta">${c.duration.toFixed(0)}s</span>`;
      div.onclick = () => {
        this.project.activeCompId = c.id;
        this.selectedLayerId = c.layers[0]?.id || null;
        this.cameraOverride = null;
        this.refreshAll();
        this.renderFrame();
      };
      compList.appendChild(div);
    }

    const c = this.comp;
    const cs = el('compSettings');
    cs.innerHTML = `
      <div class="kv-row"><span>名称</span><input id="csName" class="txt-inp" value="${esc(c.name)}"/></div>
      <div class="kv-row"><span>帧率</span><input id="csFps" type="number" class="num-inp" min="12" max="120" value="${c.fps}"/></div>
      <div class="kv-row"><span>时长(s)</span><input id="csDur" type="number" class="num-inp" min="1" max="120" value="${c.duration}"/></div>
      <div class="kv-row"><span>快门角</span><input id="csShut" type="number" class="num-inp" min="0" max="360" value="${c.shutterAngle}"/></div>
    `;
    el('csName').onchange = (e) => { c.name = e.target.value; this.refreshAll(); };
    el('csFps').onchange = (e) => { c.fps = clamp(Number(e.target.value) || 30, 12, 120); this.updateTimeUI(); };
    el('csDur').onchange = (e) => { c.duration = clamp(Number(e.target.value) || 15, 1, 120); c.workEnd = Math.min(c.workEnd, c.duration); this.renderTimeline(); };
    el('csShut').onchange = (e) => { c.shutterAngle = clamp(Number(e.target.value) || 180, 0, 360); this.renderFrame(); };

    const ng = this.project.nodeGraphs[0];
    el('sceneStats').innerHTML = `
      合成数：${this.project.comps.length} 个<br/>
      当前图层：${c.layers.length} 层<br/>
      程序节点：${ng?.nodes?.length || 0} 节点 / ${ng?.edges?.length || 0} 连线<br/>
      工作区：${(c.workStart ?? 0).toFixed(1)}s – ${(c.workEnd ?? c.duration).toFixed(1)}s
    `;

    const mini = el('leftLayerSummary');
    mini.innerHTML = '';
    for (const l of c.layers) {
      const m = LAYER_TYPE_META[l.type] || LAYER_TYPE_META.shape;
      const row = document.createElement('div');
      row.className = `layer-mini-row ${l.id === this.selectedLayerId ? 'sel' : ''}`;
      row.innerHTML = `<span style="color:${m.color}">${m.icon}</span><span class="tl-name">${esc(l.name)}</span>`;
      row.onclick = () => { this.selectedLayerId = l.id; this.refreshAll(); this.renderFrame(); };
      mini.appendChild(row);
    }
  }

  // ---------- Right Properties Inspector ----------
  renderInspector() {
    const body = el('inspectorBody');
    const l = this.selLayer;
    if (!l) {
      body.innerHTML = '<div class="ins-card" style="color:var(--text-mut)">未选中图层。在画布或时间轴点击任意图层以编辑属性。</div>';
      return;
    }
    const meta = LAYER_TYPE_META[l.type] || LAYER_TYPE_META.shape;
    const comp = this.comp;
    const t = this.currentTime;

    const parentOpts = `<option value="">无父级</option>` + comp.layers.filter(x => x.id !== l.id).map(x =>
      `<option value="${x.id}" ${l.parentId === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
    const blendOpts = [['normal', '正常'], ['add', '相加'], ['screen', '滤色'], ['multiply', '正片叠底'], ['overlay', '叠加']]
      .map(([v, lb]) => `<option value="${v}" ${l.blendMode === v ? 'selected' : ''}>${lb}</option>`).join('');
    const matteOpts = [['none', '无'], ['alpha', 'Alpha'], ['alphaInv', 'Alpha 反转'], ['luma', '亮度'], ['lumaInv', '亮度反转']]
      .map(([v, lb]) => `<option value="${v}" ${l.trackMatte === v ? 'selected' : ''}>${lb}</option>`).join('');

    let html = `
      <div class="ins-card">
        <div class="ins-card-hdr">
          <input id="insName" class="txt-inp" value="${esc(l.name)}" style="font-weight:600;max-width:170px"/>
          <span class="badge-type" style="background:${meta.color}22;color:${meta.color};border:1px solid ${meta.color}55">${meta.label}</span>
        </div>
        <div class="kv-row"><span>父级</span><select id="insParent" class="sel-inp">${parentOpts}</select></div>
        <div class="kv-row" style="margin-top:3px"><span>混合模式</span><select id="insBlend" class="sel-inp">${blendOpts}</select></div>
        <div class="kv-row" style="margin-top:3px"><span>轨道遮罩</span><select id="insMatte" class="sel-inp">${matteOpts}</select></div>
        <div class="kv-row" style="margin-top:3px"><span>入/出点</span>
          <div class="prop-inputs">
            <input id="insIn" type="number" step="0.1" class="num-inp" value="${l.inPoint.toFixed(2)}"/>
            <input id="insOut" type="number" step="0.1" class="num-inp" value="${l.outPoint.toFixed(2)}"/>
          </div>
        </div>
      </div>
      <div class="ins-card">
        <div class="ins-card-hdr">变换 (Transform)</div>
        ${this._propRowHtml('transform.anchor', '锚点')}
        ${this._propRowHtml('transform.position', '位置')}
        ${this._propRowHtml('transform.scale', '缩放')}
        ${l.is3d ? this._propRowHtml('transform.rotationX', 'X 旋转') + this._propRowHtml('transform.rotationY', 'Y 旋转') : ''}
        ${this._propRowHtml('transform.rotation', l.is3d ? 'Z 旋转' : '旋转')}
        ${this._propRowHtml('transform.opacity', '不透明度')}
      </div>
    `;

    // Type-specific sections
    if (l.type === 'mesh3d') {
      const srcL = l.data.sourceLayerId ? getLayer(comp, l.data.sourceLayerId) : null;
      const curChar = srcL?.data?.text || l.data.textChar || '钟';
      html += `
        <div class="ins-card">
          <div class="ins-card-hdr">三维几何 / 源字形</div>
          ${(l.data.source === 'extrude_text' || l.data.source === 'node' || l.data.source === 'strokes') ? `
          <div class="kv-row" style="margin-bottom:5px"><span>源汉字</span>
            <input id="insHeroChar" class="txt-inp" maxlength="4" value="${esc(curChar)}" title="更换汉字后自动重新生成笔画、三维实体、变形与火星！"/>
          </div>` : ''}
          ${this._propRowHtml('data.extrudeDepth', '挤出深度')}
          ${this._propRowHtml('data.bevelSize', '倒角宽度')}
          ${this._propRowHtml('data.bendAngle', '弯曲角度')}
          ${this._propRowHtml('data.twistAngle', '扭转角度')}
          ${l.data.source === 'strokes' ? this._propRowHtml('data.strokeReveal', '笔画显现') : ''}
        </div>
        <div class="ins-card">
          <div class="ins-card-hdr">PBR 材质与发光</div>
          ${this._propRowHtml('data.material.baseColor', '基础色')}
          ${this._propRowHtml('data.material.metallic', '金属度')}
          ${this._propRowHtml('data.material.roughness', '粗糙度')}
          ${this._propRowHtml('data.material.emissiveColor', '发光色')}
          ${this._propRowHtml('data.material.emissiveStrength', '发光强度')}
          ${this._propRowHtml('data.material.opacity', '透明度')}
        </div>
        <div class="ins-card">
          <div class="ins-card-hdr"><span>空间场 (${(l.fields || []).length})</span><button id="btnAddField" class="mini-btn">＋场</button></div>
          ${(l.fields || []).map((f, i) => `
            <div style="font-size:10px;color:#c4b5fd;margin-bottom:3px">${f.type === 'falloff' ? '距离衰减' : f.type === 'vortex' ? '旋涡' : '噪声'} #${i + 1}</div>
            ${this._propRowHtml(`fields.${i}.strength`, '场强度')}
            ${this._propRowHtml(`fields.${i}.radius`, '场半径')}
          `).join('')}
        </div>
      `;
    } else if (l.type === 'text') {
      html += `
        <div class="ins-card">
          <div class="ins-card-hdr">文字内容与排版</div>
          <textarea id="insTextContent" class="expr-area" style="min-height:48px;color:var(--text)">${esc(l.data.text)}</textarea>
          ${this._propRowHtml('data.fontSize', '字号')}
          ${this._propRowHtml('data.lineHeight', '行距')}
          ${this._propRowHtml('data.tracking', '字距')}
          ${this._propRowHtml('data.fillColor', '填充色')}
          <div class="kv-row" style="margin-top:4px"><span>动画器</span><input id="insTextAnimOn" type="checkbox" ${l.data.animator?.enabled ? 'checked' : ''}/></div>
          ${l.data.animator?.enabled ? `
            ${this._propRowHtml('data.animator.start', '范围起点')}
            ${this._propRowHtml('data.animator.end', '范围终点')}
            ${this._propRowHtml('data.animator.offset', '偏移')}
          ` : ''}
        </div>
      `;
    } else if (l.type === 'shape') {
      html += `
        <div class="ins-card">
          <div class="ins-card-hdr">矢量形状与操作</div>
          ${this._propRowHtml('data.size', '尺寸')}
          ${this._propRowHtml('data.radius', '圆角')}
          ${this._propRowHtml('data.fillColor', '填充色')}
          ${this._propRowHtml('data.strokeColor', '描边色')}
          ${this._propRowHtml('data.strokeWidth', '描边宽')}
          <div class="chip-row">
            <button class="mini-btn" data-addop="trim">＋修剪</button>
            <button class="mini-btn" data-addop="repeater">＋重复器</button>
            <button class="mini-btn" data-addop="boolean">＋布尔</button>
            <button class="mini-btn" data-addop="morph">＋形变</button>
          </div>
          ${(l.data.ops || []).map((op, i) => `
            <div style="margin-top:5px;padding-top:4px;border-top:1px solid #262c38">
              <div style="display:flex;justify-content:space-between;font-size:10px;color:#93c5fd;margin-bottom:3px">
                <span>${op.type} #${i + 1}</span>
                <span><button class="mini-ic" data-opup="${i}">↑</button><button class="mini-ic" data-opdel="${i}">✕</button></span>
              </div>
              ${op.type === 'trim' ? this._propRowHtml(`data.ops.${i}.start`, '起点%') + this._propRowHtml(`data.ops.${i}.end`, '终点%') : ''}
              ${op.type === 'repeater' ? this._propRowHtml(`data.ops.${i}.copies`, '数量') : ''}
              ${op.type === 'boolean' ? `<select class="sel-inp" data-opbool="${i}"><option value="union" ${op.op === 'union' ? 'selected' : ''}>并集</option><option value="subtract" ${op.op === 'subtract' ? 'selected' : ''}>差集</option><option value="intersect" ${op.op === 'intersect' ? 'selected' : ''}>交集</option></select>` : ''}
              ${op.type === 'morph' ? this._propRowHtml(`data.ops.${i}.progress`, '形变') : ''}
            </div>
          `).join('')}
        </div>
      `;
    } else if (l.type === 'camera') {
      html += `
        <div class="ins-card">
          <div class="ins-card-hdr">摄像机与景深</div>
          ${this._propRowHtml('data.target', '目标点')}
          ${this._propRowHtml('data.fov', '视角 FOV')}
          ${this._propRowHtml('data.focusDistance', '对焦距离')}
          ${this._propRowHtml('data.aperture', '光圈')}
        </div>
      `;
    } else if (l.type === 'light') {
      html += `
        <div class="ins-card">
          <div class="ins-card-hdr">灯光参数</div>
          ${this._propRowHtml('data.color', '光色')}
          ${this._propRowHtml('data.intensity', '强度')}
          <div class="kv-row"><span>投射阴影</span><input id="insCastShadow" type="checkbox" ${l.data.castShadow !== false ? 'checked' : ''}/></div>
        </div>
      `;
    } else if (l.type === 'particle') {
      html += `
        <div class="ins-card">
          <div class="ins-card-hdr">粒子与物理碰撞</div>
          ${this._propRowHtml('data.emitRate', '发射率')}
          ${this._propRowHtml('data.speed', '初速度')}
          ${this._propRowHtml('data.life', '寿命')}
          ${this._propRowHtml('data.drag', '阻力')}
          ${this._propRowHtml('data.gravity', '重力')}
          <div class="kv-row"><span>反弹系数</span><input id="insBounce" type="number" step="0.05" min="0" max="0.95" class="num-inp" value="${l.data.bounce ?? 0.48}"/></div>
        </div>
      `;
    } else if (l.type === 'precomp') {
      html += `
        <div class="ins-card">
          <div class="ins-card-hdr">预合成时间重映射</div>
          <div class="kv-row"><span>重映射</span><input id="insRemapOn" type="checkbox" ${l.data.timeRemapEnabled ? 'checked' : ''}/></div>
          ${l.data.timeRemapEnabled ? this._propRowHtml('data.timeRemap', '映射秒') : ''}
        </div>
      `;
    } else if (l.type === 'audio') {
      const e = evalAudioLayersAt(comp, t).perLayer[l.id]?.energy || 0;
      html += `
        <div class="ins-card">
          <div class="ins-card-hdr">音色合成 (${esc(l.data.synthType)})</div>
          ${this._propRowHtml('data.volume', '音量')}
          ${this._propRowHtml('data.pitch', '音高倍率')}
          <div class="expr-ok">当前电平：${Math.round(e * 100)}% · 事件数：${(l.data.events || []).length}</div>
          <button id="btnAudTest" class="mini-btn" style="margin-top:5px;width:100%">♪ 试听音色</button>
        </div>
      `;
    }

    body.innerHTML = html;
    this._wireInspectorEvents(l);
  }

  _propRowHtml(path, label) {
    const l = this.selLayer;
    const prop = getPropByPath(l, path);
    if (!prop) return '';
    const val = evalProp(this.comp, l, path, this.currentTime);
    const kfCls = prop.exprEnabled ? 'expr' : (prop.animated ? 'on' : '');
    let inputs = '';
    if (typeof prop.value === 'string' && prop.value.startsWith('#')) {
      inputs = `<input type="color" class="color-inp" data-ppath="${path}" value="${val}"/>`;
    } else if (Array.isArray(val)) {
      inputs = val.map((v, i) => `<input type="number" step="${prop.step || 0.05}" class="num-inp" data-ppath="${path}" data-comp="${i}" value="${Number(v).toFixed(2)}"/>`).join('');
    } else {
      inputs = `<input type="number" step="${prop.step || 0.05}" class="num-inp" data-ppath="${path}" value="${Number(val).toFixed(2)}"/>`;
    }
    return `
      <div class="prop-row">
        <button class="kf-tog ${kfCls}" data-kftog="${path}" title="开关关键帧动画 / 选中曲线">${prop.exprEnabled ? 'ƒ' : (prop.animated ? '◆' : '◇')}</button>
        <span class="prop-lbl" title="${path}" data-selprop="${path}" style="cursor:pointer;${this.selectedPropPath === path ? 'color:var(--accent)' : ''}">${esc(label)}</span>
        <div class="prop-inputs">${inputs}</div>
      </div>
    `;
  }

  _wireInspectorEvents(l) {
    const body = el('inspectorBody');
    el('insName').onchange = (e) => { this.pushUndo(); l.name = e.target.value; this.renderTimeline(); this.renderLeftPanel(); };
    el('insParent').onchange = (e) => {
      this.pushUndo();
      reparentLayerPreserveTransform(this.comp, l, e.target.value || null, this.currentTime);
      this.refreshAll();
      this.renderFrame();
      showToast('已更换父级并保留当前世界画面');
    };
    el('insBlend').onchange = (e) => { this.pushUndo(); l.blendMode = e.target.value; this.renderFrame(); };
    el('insMatte').onchange = (e) => { this.pushUndo(); l.trackMatte = e.target.value; this.renderFrame(); };
    el('insIn').onchange = (e) => { this.pushUndo(); l.inPoint = clamp(Number(e.target.value) || 0, 0, this.comp.duration); this.renderTimeline(); this.renderFrame(); };
    el('insOut').onchange = (e) => { this.pushUndo(); l.outPoint = clamp(Number(e.target.value) || this.comp.duration, 0, this.comp.duration); this.renderTimeline(); this.renderFrame(); };

    const hc = el('insHeroChar');
    if (hc) {
      hc.onchange = (e) => {
        const ch = (e.target.value || '钟').trim() || '钟';
        this.pushUndo();
        if (l.data.sourceLayerId) {
          const src = getLayer(this.comp, l.data.sourceLayerId);
          if (src?.data) src.data.text = ch;
        }
        l.data.textChar = ch;
        // Also update TextGlyph node if present so node graph mirrors the new character!
        const ng = this.project.nodeGraphs[0];
        const tNode = ng?.nodes?.find(n => n.type === 'textGlyph');
        if (tNode) tNode.params.text = ch;
        this.renderer.invalidateCaches();
        this.renderFrame();
        if (this.dockTab === 'nodes') this.renderNodeGraph();
        showToast(`源字已切换为「${ch}」，已重算轮廓、三维实体、变形与火星`);
      };
    }

    const tc = el('insTextContent');
    if (tc) {
      tc.oninput = (e) => {
        this.pushUndo(`txt_${l.id}`);
        l.data.text = e.target.value;
        this.renderer.invalidateCaches();
        this.renderFrame();
      };
    }
    const taOn = el('insTextAnimOn');
    if (taOn) taOn.onchange = (e) => { this.pushUndo(); l.data.animator.enabled = e.target.checked; this.renderInspector(); this.renderFrame(); };
    const cs = el('insCastShadow');
    if (cs) cs.onchange = (e) => { this.pushUndo(); l.data.castShadow = e.target.checked; this.renderFrame(); };
    const bn = el('insBounce');
    if (bn) bn.onchange = (e) => { this.pushUndo(); l.data.bounce = clamp(Number(e.target.value) || 0.48, 0, 0.95); this.renderer.particleCache.invalidate(l.id); this.renderFrame(); };
    const rm = el('insRemapOn');
    if (rm) rm.onchange = (e) => { this.pushUndo(); l.data.timeRemapEnabled = e.target.checked; this.renderInspector(); this.renderFrame(); };
    const audT = el('btnAudTest');
    if (audT) audT.onclick = () => {
      this.audio.ensureContext();
      if (l.data.synthType === 'anvil') this.audio.playAnvilStrike(0.85, 1.0, 0.85, 1.6);
      else if (l.data.synthType === 'swell') this.audio.playSwell(0.6, 1.0, 1.8);
      else this.audio.playChime(0.45, 1.0, 1.8);
    };
    const addF = el('btnAddField');
    if (addF) addF.onclick = () => {
      this.pushUndo();
      l.fields = l.fields || [];
      l.fields.push({ id: uid('fld'), type: 'noise', enabled: true, frequency: 1.5, pos: makeProp([0, 0.3, 0]), radius: makeProp(1.8), strength: makeProp(0.22) });
      this.renderInspector();
      this.renderFrame();
    };

    body.querySelectorAll('[data-addop]').forEach(b => {
      b.onclick = () => {
        this.pushUndo();
        l.data.ops = l.data.ops || [];
        const tp = b.dataset.addop;
        if (tp === 'trim') l.data.ops.push({ type: 'trim', enabled: true, start: makeProp(0), end: makeProp(65), offset: makeProp(0) });
        else if (tp === 'repeater') l.data.ops.push({ type: 'repeater', enabled: true, copies: makeProp(3), offsetX: 80, offsetY: 0, rotDeg: 10, scaleStep: 0.9 });
        else if (tp === 'boolean') l.data.ops.push({ type: 'boolean', enabled: true, op: 'subtract', shapeB: makeEllipseContours(65, 65, 24) });
        else if (tp === 'morph') l.data.ops.push({ type: 'morph', enabled: true, progress: makeProp(0.45), targetContours: makeEllipseContours(90, 90, 28) });
        this.renderInspector();
        this.renderFrame();
      };
    });
    body.querySelectorAll('[data-opup]').forEach(b => {
      b.onclick = () => {
        const i = Number(b.dataset.opup);
        if (i <= 0) return;
        this.pushUndo();
        const tmp = l.data.ops[i - 1]; l.data.ops[i - 1] = l.data.ops[i]; l.data.ops[i] = tmp;
        this.renderInspector(); this.renderFrame();
      };
    });
    body.querySelectorAll('[data-opdel]').forEach(b => {
      b.onclick = () => { this.pushUndo(); l.data.ops.splice(Number(b.dataset.opdel), 1); this.renderInspector(); this.renderFrame(); };
    });
    body.querySelectorAll('[data-opbool]').forEach(sel => {
      sel.onchange = () => { this.pushUndo(); l.data.ops[Number(sel.dataset.opbool)].op = sel.value; this.renderFrame(); };
    });

    body.querySelectorAll('[data-kftog]').forEach(btn => {
      btn.onclick = () => {
        const path = btn.dataset.kftog;
        const prop = getPropByPath(l, path);
        if (!prop) return;
        this.pushUndo();
        togglePropStopwatch(prop, this.currentTime, evalProp(this.comp, l, path, this.currentTime));
        this.selectedPropPath = path;
        this.refreshAll();
      };
    });
    body.querySelectorAll('[data-selprop]').forEach(sp => {
      sp.onclick = () => {
        this.selectedPropPath = sp.dataset.selprop;
        this.renderInspector();
        this.renderExprPane();
        if (this.dockTab === 'curve') this.drawCurveEditor();
      };
    });
    body.querySelectorAll('[data-ppath]').forEach(inp => {
      inp.oninput = () => {
        const path = inp.dataset.ppath;
        const prop = getPropByPath(l, path);
        if (!prop) return;
        this.pushUndo(`prop_${l.id}_${path}`);
        if (inp.type === 'color') {
          setPropValue(prop, inp.value, this.currentTime);
        } else if (inp.dataset.comp !== undefined) {
          const cur = [...(evalProp(this.comp, l, path, this.currentTime) || prop.value)];
          cur[Number(inp.dataset.comp)] = Number(inp.value) || 0;
          setPropValue(prop, cur, this.currentTime);
        } else {
          setPropValue(prop, Number(inp.value) || 0, this.currentTime);
        }
        this.renderer.particleCache.invalidate();
        this.renderFrame();
        this.renderTimeline();
        if (this.dockTab === 'curve') this.drawCurveEditor();
      };
      inp.onchange = () => this.undo.endTransaction();
    });
  }

  _syncInspectorValuesLive() {
    const l = this.selLayer;
    if (!l) return;
    el('inspectorBody').querySelectorAll('[data-ppath]').forEach(inp => {
      if (document.activeElement === inp) return;
      const val = evalProp(this.comp, l, inp.dataset.ppath, this.currentTime);
      if (inp.type === 'color') {
        if (typeof val === 'string' && val.startsWith('#')) inp.value = val;
      } else if (inp.dataset.comp !== undefined && Array.isArray(val)) {
        inp.value = Number(val[Number(inp.dataset.comp)] ?? 0).toFixed(2);
      } else if (typeof val === 'number') {
        inp.value = val.toFixed(2);
      }
    });
  }

  // ---------- Masks & Effects Pane ----------
  renderFXPane() {
    const body = el('fxBody');
    const l = this.selLayer;
    if (!l) { body.innerHTML = '<div class="ins-card">请先选择图层</div>'; return; }
    let html = `
      <div class="ins-card">
        <div class="ins-card-hdr"><span>效果栈</span>
          <select id="addFxSel" class="tb-select" style="max-width:95px">
            <option value="">＋效果</option>
            <option value="glow">发光</option>
            <option value="blur">高斯模糊</option>
            <option value="dropShadow">投影</option>
            <option value="hsl">HSL色相</option>
          </select>
        </div>
        ${(l.effects || []).map((fx, i) => `
          <div style="border-top:1px solid #262c38;padding-top:4px;margin-top:4px">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <label><input type="checkbox" data-fxtog="${i}" ${fx.enabled !== false ? 'checked' : ''}/> ${fx.type}</label>
              <span><button class="mini-ic" data-fxup="${i}">↑</button><button class="mini-ic" data-fxdel="${i}">✕</button></span>
            </div>
          </div>
        `).join('') || '<div style="color:var(--text-mut);font-size:10.5px">无效果</div>'}
      </div>
      <div class="ins-card">
        <div class="ins-card-hdr"><span>蒙版</span>
          <button id="btnAddMask" class="mini-btn">＋椭圆蒙版</button>
        </div>
        ${(l.masks || []).map((m, i) => `
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:10.5px;margin-top:4px">
            <span>${m.type} · 羽化 ${m.feather || 0}px</span>
            <label><input type="checkbox" data-minv="${i}" ${m.invert ? 'checked' : ''}/>反转</label>
            <button class="mini-ic" data-mdel="${i}">✕</button>
          </div>
        `).join('') || '<div style="color:var(--text-mut);font-size:10.5px">无蒙版</div>'}
      </div>
    `;
    body.innerHTML = html;
    el('addFxSel').onchange = (e) => {
      const tp = e.target.value; if (!tp) return;
      this.pushUndo();
      l.effects = l.effects || [];
      if (tp === 'glow') l.effects.push({ id: uid('fx'), type: 'glow', enabled: true, intensity: makeProp(0.45), radius: makeProp(14), color: '#ff8d3a' });
      else if (tp === 'blur') l.effects.push({ id: uid('fx'), type: 'blur', enabled: true, radius: makeProp(6) });
      else if (tp === 'dropShadow') l.effects.push({ id: uid('fx'), type: 'dropShadow', enabled: true, offsetX: 8, offsetY: 10, radius: makeProp(12), color: 'rgba(0,0,0,0.65)' });
      else if (tp === 'hsl') l.effects.push({ id: uid('fx'), type: 'hsl', enabled: true, hue: makeProp(30), sat: makeProp(120), light: makeProp(105) });
      this.renderFXPane(); this.renderFrame();
    };
    body.querySelectorAll('[data-fxtog]').forEach(cb => cb.onchange = () => { this.pushUndo(); l.effects[Number(cb.dataset.fxtog)].enabled = cb.checked; this.renderFrame(); });
    body.querySelectorAll('[data-fxup]').forEach(b => b.onclick = () => { const i = Number(b.dataset.fxup); if (i > 0) { this.pushUndo(); [l.effects[i - 1], l.effects[i]] = [l.effects[i], l.effects[i - 1]]; this.renderFXPane(); this.renderFrame(); } });
    body.querySelectorAll('[data-fxdel]').forEach(b => b.onclick = () => { this.pushUndo(); l.effects.splice(Number(b.dataset.fxdel), 1); this.renderFXPane(); this.renderFrame(); });
    el('btnAddMask').onclick = () => { this.pushUndo(); l.masks = l.masks || []; l.masks.push({ type: 'ellipse', enabled: true, invert: false, feather: 12, pos: [0, 0], size: [320, 220] }); this.renderFXPane(); this.renderFrame(); };
    body.querySelectorAll('[data-minv]').forEach(cb => cb.onchange = () => { this.pushUndo(); l.masks[Number(cb.dataset.minv)].invert = cb.checked; this.renderFrame(); });
    body.querySelectorAll('[data-mdel]').forEach(b => b.onclick = () => { this.pushUndo(); l.masks.splice(Number(b.dataset.mdel), 1); this.renderFXPane(); this.renderFrame(); });
  }

  // ---------- Expression Editor Pane ----------
  renderExprPane() {
    const body = el('exprBody');
    const l = this.selLayer;
    if (!l) { body.innerHTML = '<div class="ins-card">请先选择图层</div>'; return; }
    const props = listLayerAnimProps(l);
    if (!props.some(p => p.path === this.selectedPropPath)) this.selectedPropPath = props[0]?.path || 'transform.position';
    const prop = getPropByPath(l, this.selectedPropPath);
    if (!prop) return;
    const val = evalProp(this.comp, l, this.selectedPropPath, this.currentTime);
    const valStr = Array.isArray(val) ? `[${val.map(v => Number(v).toFixed(3)).join(', ')}]` : (typeof val === 'number' ? val.toFixed(4) : String(val));

    body.innerHTML = `
      <div class="ins-card">
        <div class="ins-card-hdr">属性表达式</div>
        <select id="exprPropSel" class="sel-inp" style="margin-bottom:6px">
          ${props.map(p => `<option value="${p.path}" ${p.path === this.selectedPropPath ? 'selected' : ''}>${esc(p.group)} · ${esc(p.label)} ${p.prop.exprEnabled ? 'ƒ' : ''}</option>`).join('')}
        </select>
        <label style="display:flex;align-items:center;gap:5px;margin-bottom:5px;font-size:11px">
          <input id="exprEnable" type="checkbox" ${prop.exprEnabled ? 'checked' : ''}/> 启用表达式
        </label>
        <textarea id="exprInput" class="expr-area" placeholder="例如：wiggle(3, 0.25) 或 thisComp.layer(&quot;控制器&quot;).transform.rotation">${esc(prop.expression || '')}</textarea>
        <button id="btnApplyExpr" class="tb-btn tb-accent-soft" style="margin-top:5px;width:100%">应用并求值</button>
        <div id="exprResult" class="${prop.exprError ? 'expr-err' : 'expr-ok'}">
          ${prop.exprError ? `错误：${esc(prop.exprError)}（已退回关键帧值）` : `当前结果：${esc(valStr)}`}
        </div>
        <div class="sec-hdr" style="margin-top:8px">常用表达式片段</div>
        <div class="chip-row">
          <button class="snip-btn" data-sn="wiggle(4, 0.15)">wiggle</button>
          <button class="snip-btn" data-sn='loopOut("pingpong")'>loopOut</button>
          <button class="snip-btn" data-sn="linear(time, 0, 5, 0, 1)">linear</button>
          <button class="snip-btn" data-sn="ease(time, 2, 6, 0, 1)">ease</button>
          <button class="snip-btn" data-sn='value + thisComp.layer("控制器").transform.rotation * 0.02'>跨层引用</button>
          <button class="snip-btn" data-sn="valueAtTime(Math.max(0, time - 0.25))">valueAtTime</button>
        </div>
      </div>
    `;
    el('exprPropSel').onchange = (e) => { this.selectedPropPath = e.target.value; this.renderExprPane(); if (this.dockTab === 'curve') this.drawCurveEditor(); };
    const apply = () => {
      this.pushUndo();
      prop.expression = el('exprInput').value;
      prop.exprEnabled = el('exprEnable').checked && !!prop.expression.trim();
      evalProp(this.comp, l, this.selectedPropPath, this.currentTime);
      this.renderExprPane();
      this.renderInspector();
      this.renderFrame();
      if (this.dockTab === 'curve') this.drawCurveEditor();
    };
    el('btnApplyExpr').onclick = apply;
    el('exprEnable').onchange = apply;
    body.querySelectorAll('[data-sn]').forEach(b => {
      b.onclick = () => { el('exprInput').value = b.dataset.sn; el('exprEnable').checked = true; apply(); };
    });
  }

  // ---------- Bottom Dock & Timeline ----------
  _bindDock() {
    document.querySelectorAll('.dtab').forEach(btn => {
      btn.onclick = () => {
        this.dockTab = btn.dataset.dock;
        document.querySelectorAll('.dtab').forEach(b => b.classList.toggle('active', b === btn));
        el('dockTimeline').classList.toggle('hidden', this.dockTab !== 'timeline');
        el('dockCurve').classList.toggle('hidden', this.dockTab !== 'curve');
        el('dockNodes').classList.toggle('hidden', this.dockTab !== 'nodes');
        if (this.dockTab === 'curve') { this.populateCurveProps(); this.drawCurveEditor(); }
        if (this.dockTab === 'nodes') this.renderNodeGraph();
      };
    });

    el('btnExpandDock').onclick = () => {
      el('app').classList.toggle('dock-expanded');
      setTimeout(() => { this.renderFrame(); this.renderTimeline(); if (this.dockTab === 'curve') this.drawCurveEditor(); }, 40);
    };
    el('btnPlay').onclick = () => this.togglePlay();
    el('btnStart').onclick = () => this.seekTo(0);
    el('btnStepBack').onclick = () => this.seekTo(this.currentTime - 1 / (this.comp.fps || 30));
    el('btnStepFwd').onclick = () => this.seekTo(this.currentTime + 1 / (this.comp.fps || 30));
    el('btnPrevKf').onclick = () => this.jumpKeyframe(-1);
    el('btnNextKf').onclick = () => this.jumpKeyframe(1);
    el('btnLoop').onclick = (e) => { this.loop = !this.loop; e.currentTarget.classList.toggle('active', this.loop); };
    el('btnSnap').onclick = (e) => { this.snap = !this.snap; e.currentTarget.classList.toggle('active', this.snap); };
    el('btnMute').onclick = (e) => { this.audio.muted = !this.audio.muted; e.currentTarget.textContent = this.audio.muted ? '🔇' : '🔊'; };
    el('btnEasyEase').onclick = () => this.applyEasyEaseSelected();
    el('btnPrecomp').onclick = () => this.precomposeSelectedLayer();

    el('btnMoveUp').onclick = () => this.moveLayerOrder(-1);
    el('btnMoveDown').onclick = () => this.moveLayerOrder(1);
    el('btnDupLayer').onclick = () => this.duplicateSelectedLayer();
    el('btnDelLayer').onclick = () => this.deleteSelectedLayer();

    el('tlZoom').oninput = (e) => { this.tlZoom = Number(e.target.value) || 1; this.renderTimeline(); this.updateTimeUI(); };

    // Keyframe action buttons
    el('btnKfLinear').onclick = () => this.setSelectedKfInterp('linear');
    el('btnKfBezier').onclick = () => this.setSelectedKfInterp('bezier');
    el('btnKfHold').onclick = () => this.setSelectedKfInterp('hold');
    el('btnKfCopy').onclick = () => this.copySelectedKeyframes();
    el('btnKfPaste').onclick = () => this.pasteKeyframes();
    el('btnKfStretch').onclick = () => this.stretchSelectedKeyframes(1.25);
    el('btnKfDel').onclick = () => this.deleteSelectedKeyframes();

    // Ruler scrubbing
    const ruler = el('tlRulerCanvas');
    let scrubbing = false;
    const scrubAt = (e) => {
      const rect = ruler.getBoundingClientRect();
      const x = clamp(e.clientX - rect.left, 0, rect.width);
      this.seekTo((x / Math.max(1, rect.width)) * this.comp.duration, true);
    };
    ruler.addEventListener('pointerdown', (e) => { scrubbing = true; ruler.setPointerCapture(e.pointerId); scrubAt(e); });
    ruler.addEventListener('pointermove', (e) => { if (scrubbing) scrubAt(e); });
    ruler.addEventListener('pointerup', () => { if (scrubbing) { scrubbing = false; this._syncInspectorValuesLive(); if (this.dockTab === 'curve') this.drawCurveEditor(); } });

    // Curve Editor controls
    el('curvePropSelect').onchange = (e) => { this.selectedPropPath = e.target.value; this.drawCurveEditor(); };
    document.querySelectorAll('[data-cmode]').forEach(b => {
      b.onclick = () => {
        this.curveMode = b.dataset.cmode;
        document.querySelectorAll('[data-cmode]').forEach(x => x.classList.toggle('active', x === b));
        this.drawCurveEditor();
      };
    });
    this._bindCurveCanvas();

    // Node Graph controls
    el('addNodeSelect').onchange = (e) => {
      const tp = e.target.value; if (!tp) return;
      this.pushUndo();
      const ng = this.project.nodeGraphs[0];
      const nd = createNode(tp, 160 + (ng.nodes.length % 5) * 45, 70 + (ng.nodes.length % 3) * 55);
      ng.nodes.push(nd);
      this.selectedNodeIds = new Set([nd.id]);
      this.renderNodeGraph();
      e.target.value = '';
    };
    el('btnNodeDup').onclick = () => {
      const ng = this.project.nodeGraphs[0];
      const id = [...this.selectedNodeIds][0];
      if (!id) return;
      this.pushUndo();
      const cp = duplicateNode(ng, id);
      if (cp) this.selectedNodeIds = new Set([cp.id]);
      this.renderNodeGraph();
    };
    el('btnNodeGroup').onclick = () => {
      const ng = this.project.nodeGraphs[0];
      if (this.selectedNodeIds.size < 2) { showToast('请选择至少 2 个非输出节点（按 Shift 点选）'); return; }
      this.pushUndo();
      const g = encapsulateGroup(ng, [...this.selectedNodeIds], '封装几何组');
      if (g) { this.selectedNodeIds = new Set([g.id]); this.renderNodeGraph(); this.renderFrame(); showToast('已封装为可复用节点组'); }
    };
    el('btnNodeDel').onclick = () => {
      const ng = this.project.nodeGraphs[0];
      if (!this.selectedNodeIds.size) return;
      this.pushUndo();
      ng.nodes = ng.nodes.filter(n => !this.selectedNodeIds.has(n.id));
      ng.edges = ng.edges.filter(e => !this.selectedNodeIds.has(e.fromNode) && !this.selectedNodeIds.has(e.toNode));
      this.selectedNodeIds.clear();
      this.renderNodeGraph();
      this.renderFrame();
    };
  }

  renderMarkerJumps() {
    const mj = el('markerJumps');
    mj.innerHTML = '';
    for (const m of (this.comp?.markers || []).slice(0, 5)) {
      const b = document.createElement('button');
      b.className = 'mk-btn';
      b.textContent = m.label;
      b.onclick = () => this.seekTo(m.t);
      mj.appendChild(b);
    }
  }

  renderTimeline() {
    const comp = this.comp;
    if (!comp) return;
    const rowsEl = el('tlLayerRows');
    const tracksEl = el('tlTrackRows');
    const wrap = el('tlTracksWrap');
    const ruler = el('tlRulerCanvas');
    const trackW = Math.max(480, Math.round((wrap.clientWidth || 720) * this.tlZoom));
    ruler.width = trackW;
    ruler.height = 24;
    ruler.style.width = `${trackW}px`;

    // Draw ruler ticks & stage markers
    const rctx = ruler.getContext('2d');
    rctx.fillStyle = '#141820';
    rctx.fillRect(0, 0, trackW, 24);
    const dur = comp.duration || 15;
    const secStep = dur <= 10 ? 1 : (this.tlZoom >= 2.2 ? 0.5 : 1);
    rctx.font = '10px monospace';
    rctx.fillStyle = '#8b95a7';
    rctx.strokeStyle = '#333b4d';
    for (let s = 0; s <= dur + 1e-4; s += secStep) {
      const x = (s / dur) * trackW;
      const isMajor = Math.abs(s - Math.round(s)) < 0.01;
      rctx.beginPath();
      rctx.moveTo(x, isMajor ? 11 : 17);
      rctx.lineTo(x, 24);
      rctx.stroke();
      if (isMajor) rctx.fillText(`${s.toFixed(0)}s`, x + 3, 10);
    }
    for (const m of comp.markers || []) {
      const x = (m.t / dur) * trackW;
      rctx.fillStyle = m.color || '#ff8133';
      rctx.fillRect(x - 1, 0, 2, 24);
    }

    rowsEl.innerHTML = '';
    tracksEl.innerHTML = '';
    tracksEl.style.width = `${trackW}px`;

    comp.layers.forEach((l) => {
      const meta = LAYER_TYPE_META[l.type] || LAYER_TYPE_META.shape;
      const pName = l.parentId ? getLayer(comp, l.parentId)?.name : null;

      // Left header row
      const r = document.createElement('div');
      r.className = `tl-row ${l.id === this.selectedLayerId ? 'sel' : ''}`;
      r.innerHTML = `
        <span class="tl-eye ${l.visible ? '' : 'off'}" title="显示/隐藏">◉</span>
        <span class="tl-lock ${l.locked ? 'on' : ''}" title="锁定">🔒</span>
        <span class="tl-mb ${l.motionBlur ? 'on' : ''}" title="运动模糊">◐</span>
        <span class="tl-dot" style="background:${meta.color}"></span>
        <span class="tl-name">${esc(l.name)}</span>
        ${pName ? `<span class="tl-parent-tag" title="父级：${esc(pName)}">↳${esc(pName.slice(0, 4))}</span>` : ''}
      `;
      r.querySelector('.tl-eye').onclick = (e) => { e.stopPropagation(); this.pushUndo(); l.visible = !l.visible; this.renderTimeline(); this.renderFrame(); };
      r.querySelector('.tl-lock').onclick = (e) => { e.stopPropagation(); l.locked = !l.locked; this.renderTimeline(); };
      r.querySelector('.tl-mb').onclick = (e) => { e.stopPropagation(); this.pushUndo(); l.motionBlur = !l.motionBlur; this.renderTimeline(); this.renderFrame(); };
      r.onclick = () => { this.selectedLayerId = l.id; this.refreshAll(); this.renderFrame(); };
      rowsEl.appendChild(r);

      // Right track row
      const tr = document.createElement('div');
      tr.className = 'tl-track';
      const bar = document.createElement('div');
      bar.className = `tl-bar ${l.id === this.selectedLayerId ? 'sel' : ''}`;
      const bx = (l.inPoint / dur) * trackW;
      const bw = Math.max(8, ((l.outPoint - l.inPoint) / dur) * trackW);
      bar.style.left = `${bx}px`;
      bar.style.width = `${bw}px`;
      bar.style.background = `${meta.color}44`;
      bar.style.borderColor = l.id === this.selectedLayerId ? '#ff8133' : `${meta.color}88`;

      // Audio waveform rendered right inside audio clip bar!
      if (l.type === 'audio') {
        const wf = document.createElement('canvas');
        wf.className = 'tl-wf';
        wf.width = Math.max(40, Math.round(bw));
        wf.height = 16;
        const wctx = wf.getContext('2d');
        const samples = computeAudioWaveform(comp, l, Math.min(180, Math.max(30, Math.round(bw / 3))));
        wctx.fillStyle = '#2dd4bf';
        const step = wf.width / samples.length;
        for (let i = 0; i < samples.length; i++) {
          const hh = Math.max(1, samples[i] * 14);
          wctx.fillRect(i * step, 8 - hh * 0.5, Math.max(1, step - 1), hh);
        }
        bar.appendChild(wf);
      }

      bar.onclick = (e) => { e.stopPropagation(); this.selectedLayerId = l.id; this.refreshAll(); };
      tr.appendChild(bar);

      // Render diamonds for ALL animated properties on this layer
      const props = listLayerAnimProps(l);
      for (const pInfo of props) {
        for (const kf of pInfo.prop.keyframes || []) {
          const key = `${l.id}|${pInfo.path}|${kf.id}`;
          const kd = document.createElement('div');
          const modeCls = kf.interpOut === 'hold' ? 'hold' : kf.interpOut === 'linear' ? 'linear' : '';
          kd.className = `tl-kf ${modeCls} ${this.selectedKfKeys.has(key) ? 'sel' : ''}`;
          kd.style.left = `${(kf.t / dur) * trackW}px`;
          kd.title = `${l.name} · ${pInfo.label} @ ${kf.t.toFixed(2)}s`;
          kd.onclick = (e) => {
            e.stopPropagation();
            if (!e.shiftKey) this.selectedKfKeys.clear();
            this.selectedKfKeys.add(key);
            this.selectedLayerId = l.id;
            this.selectedPropPath = pInfo.path;
            this.currentTime = kf.t;
            this.renderTimeline();
            this.updateTimeUI();
            this.renderFrame();
          };
          kd.onpointerdown = (e) => {
            e.stopPropagation();
            const startX = e.clientX;
            const origT = kf.t;
            let moved = false;
            const onMove = (ev) => {
              const dx = ev.clientX - startX;
              if (Math.abs(dx) > 3) {
                if (!moved) { this.pushUndo(`kfdrag_${kf.id}`); moved = true; }
                kf.t = clamp(origT + (dx / trackW) * dur, 0, dur);
                sortKeyframes(pInfo.prop);
                kd.style.left = `${(kf.t / dur) * trackW}px`;
              }
            };
            const onUp = () => {
              window.removeEventListener('pointermove', onMove);
              window.removeEventListener('pointerup', onUp);
              if (moved) { this.undo.endTransaction(); this.renderer.particleCache.invalidate(); this.renderFrame(); }
            };
            window.addEventListener('pointermove', onMove);
            window.addEventListener('pointerup', onUp);
          };
          tr.appendChild(kd);
        }
      }
      tracksEl.appendChild(tr);
    });

    // Keep row scroll in sync
    rowsEl.onscroll = () => { wrap.scrollTop = rowsEl.scrollTop; };
    wrap.onscroll = () => { rowsEl.scrollTop = wrap.scrollTop; };
    this.updateTimeUI();
  }

  _iterateSelectedKfs(cb) {
    const comp = this.comp;
    for (const key of this.selectedKfKeys) {
      const [lid, path, kid] = key.split('|');
      const l = getLayer(comp, lid);
      const prop = getPropByPath(l, path);
      const kf = prop?.keyframes?.find(k => k.id === kid);
      if (l && prop && kf) cb(l, prop, kf, key);
    }
  }

  applyEasyEaseSelected() {
    let n = 0;
    this.pushUndo();
    this._iterateSelectedKfs((_, __, kf) => { applyEasyEase(kf); n++; });
    if (n === 0 && this.selLayer) {
      const p = getPropByPath(this.selLayer, this.selectedPropPath);
      if (p?.keyframes?.length) { p.keyframes.forEach(applyEasyEase); n = p.keyframes.length; }
    }
    this.renderTimeline();
    if (this.dockTab === 'curve') this.drawCurveEditor();
    showToast(n ? `已对 ${n} 个关键帧应用缓入缓出 (F9)` : '请先选中关键帧');
  }

  setSelectedKfInterp(mode) {
    this.pushUndo();
    let n = 0;
    this._iterateSelectedKfs((_, __, kf) => { kf.interpIn = mode; kf.interpOut = mode; n++; });
    this.renderTimeline();
    if (this.dockTab === 'curve') this.drawCurveEditor();
    if (n) showToast(`已设为：${mode}`);
  }

  copySelectedKeyframes() {
    this.kfClipboard = [];
    this._iterateSelectedKfs((_, prop, kf) => this.kfClipboard.push({ kf: copyKeyframes([kf])[0], propLabel: prop.label }));
    showToast(`已复制 ${this.kfClipboard.length} 个关键帧`);
  }

  pasteKeyframes() {
    if (!this.kfClipboard.length || !this.selLayer) return;
    const prop = getPropByPath(this.selLayer, this.selectedPropPath);
    if (!prop) return;
    this.pushUndo();
    prop.animated = true;
    const minT = Math.min(...this.kfClipboard.map(x => x.kf.t));
    for (const item of this.kfClipboard) {
      prop.keyframes.push({ ...item.kf, id: uid('kf'), t: clamp(this.currentTime + (item.kf.t - minT), 0, this.comp.duration) });
    }
    sortKeyframes(prop);
    this.renderTimeline();
    showToast('已粘贴关键帧');
  }

  stretchSelectedKeyframes(factor = 1.25) {
    const list = [];
    this._iterateSelectedKfs((_, prop, kf) => list.push({ prop, kf }));
    if (list.length < 2) { showToast('请先 Shift 多选至少 2 个关键帧'); return; }
    this.pushUndo();
    const minT = Math.min(...list.map(x => x.kf.t));
    list.forEach(x => { x.kf.t = clamp(minT + (x.kf.t - minT) * factor, 0, this.comp.duration); sortKeyframes(x.prop); });
    this.renderTimeline();
    showToast(`已按 ${factor}× 拉伸所选关键帧`);
  }

  deleteSelectedKeyframes() {
    if (!this.selectedKfKeys.size) return;
    this.pushUndo();
    this._iterateSelectedKfs((_, prop, kf) => {
      prop.keyframes = prop.keyframes.filter(x => x.id !== kf.id);
    });
    this.selectedKfKeys.clear();
    this.renderTimeline();
    this.renderFrame();
  }

  jumpKeyframe(dir) {
    const l = this.selLayer;
    if (!l) return;
    const times = [];
    for (const p of listLayerAnimProps(l)) for (const k of p.prop.keyframes || []) times.push(k.t);
    times.sort((a, b) => a - b);
    const t = this.currentTime;
    const target = dir > 0 ? times.find(x => x > t + 0.02) : [...times].reverse().find(x => x < t - 0.02);
    if (target !== undefined) this.seekTo(target);
  }

  moveLayerOrder(delta) {
    const comp = this.comp;
    const idx = comp.layers.findIndex(l => l.id === this.selectedLayerId);
    const next = idx + delta;
    if (idx < 0 || next < 0 || next >= comp.layers.length) return;
    this.pushUndo();
    [comp.layers[idx], comp.layers[next]] = [comp.layers[next], comp.layers[idx]];
    this.renderTimeline(); this.renderFrame();
  }

  duplicateSelectedLayer() {
    const l = this.selLayer; if (!l) return;
    this.pushUndo();
    const cp = deepClone(l);
    cp.id = uid(l.type);
    cp.name = `${l.name} 副本`;
    const idx = this.comp.layers.indexOf(l);
    this.comp.layers.splice(Math.max(0, idx), 0, cp);
    this.selectedLayerId = cp.id;
    this.refreshAll(); this.renderFrame();
    showToast('已复制图层');
  }

  deleteSelectedLayer() {
    const l = this.selLayer; if (!l) return;
    this.pushUndo();
    this.comp.layers = this.comp.layers.filter(x => x.id !== l.id);
    this.selectedLayerId = this.comp.layers[0]?.id || null;
    this.renderer.invalidateCaches();
    this.refreshAll(); this.renderFrame();
    showToast('已删除图层');
  }

  precomposeSelectedLayer() {
    const l = this.selLayer; if (!l) return;
    this.pushUndo();
    const parentComp = this.comp;
    const sub = createComp(`预合成 · ${l.name}`, { width: parentComp.width, height: parentComp.height, fps: parentComp.fps, duration: parentComp.duration, bgColor: '#000000' });
    const inner = deepClone(l);
    inner.parentId = null;
    sub.layers.push(inner);
    this.project.comps.push(sub);
    const preLayer = createLayer('precomp', sub.name, parentComp.duration, {
      inPoint: l.inPoint, outPoint: l.outPoint,
      data: { compId: sub.id, timeRemapEnabled: false, timeRemap: makeProp(0) },
    });
    const idx = parentComp.layers.indexOf(l);
    parentComp.layers.splice(idx, 1, preLayer);
    this.selectedLayerId = preLayer.id;
    this.refreshAll(); this.renderFrame();
    showToast(`已原位预合成：${sub.name}`);
  }

  // ---------- Curve Editor (Value & True Spatial Speed Curves) ----------
  populateCurveProps() {
    const sel = el('curvePropSelect');
    const l = this.selLayer;
    if (!l) { sel.innerHTML = ''; return; }
    const props = listLayerAnimProps(l);
    if (!props.some(p => p.path === this.selectedPropPath)) this.selectedPropPath = props.find(p => p.prop.animated)?.path || props[0]?.path;
    sel.innerHTML = props.map(p => `<option value="${p.path}" ${p.path === this.selectedPropPath ? 'selected' : ''}>${esc(p.group)} · ${esc(p.label)} ${p.prop.animated ? '◆' : ''}${p.prop.exprEnabled ? ' ƒ' : ''}</option>`).join('');
  }

  drawCurveEditor() {
    const canvas = el('curveCanvas');
    const rect = canvas.parentElement.getBoundingClientRect();
    const w = Math.max(300, Math.round(rect.width || 800));
    const h = Math.max(120, Math.round(rect.height || 180));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = w * dpr; canvas.height = h * dpr;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#0d1015';
    ctx.fillRect(0, 0, w, h);

    const l = this.selLayer;
    const comp = this.comp;
    const prop = getPropByPath(l, this.selectedPropPath);
    if (!l || !prop) return;

    const pad = { l: 48, r: 16, t: 16, b: 22 };
    const pw = w - pad.l - pad.r, ph = h - pad.t - pad.b;
    const dur = comp.duration || 15;
    const samples = 140;
    const vals = [];
    const kfVals = [];

    for (let i = 0; i <= samples; i++) {
      const st = (i / samples) * dur;
      if (this.curveMode === 'speed') {
        vals.push(evalPropSpeed(comp, l, this.selectedPropPath, st, 0));
      } else {
        const fv = evalProp(comp, l, this.selectedPropPath, st);
        const kv = evalPropKeyframes(prop, st);
        vals.push(Array.isArray(fv) ? (fv[0] ?? 0) : Number(fv) || 0);
        kfVals.push(Array.isArray(kv) ? (kv[0] ?? 0) : Number(kv) || 0);
      }
    }

    let minV = Math.min(...vals, ...(kfVals.length ? kfVals : [vals[0]]));
    let maxV = Math.max(...vals, ...(kfVals.length ? kfVals : [vals[0]]));
    if (Math.abs(maxV - minV) < 0.05) { minV -= 1; maxV += 1; }
    const vMargin = (maxV - minV) * 0.14;
    minV -= vMargin; maxV += vMargin;
    const tx = (t) => pad.l + (t / dur) * pw;
    const ty = (v) => pad.t + (1 - (v - minV) / (maxV - minV)) * ph;

    // Grid lines
    ctx.strokeStyle = '#1b202b'; ctx.lineWidth = 1;
    ctx.fillStyle = '#6f7c91'; ctx.font = '10px monospace';
    for (let i = 0; i <= 4; i++) {
      const v = lerp(minV, maxV, i / 4);
      const y = ty(v);
      ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(w - pad.r, y); ctx.stroke();
      ctx.fillText(v.toFixed(1), 4, y + 3);
    }
    for (let s = 0; s <= dur; s += Math.max(1, Math.round(dur / 8))) {
      const x = tx(s);
      ctx.beginPath(); ctx.moveTo(x, pad.t); ctx.lineTo(x, h - pad.b); ctx.stroke();
      ctx.fillText(`${s}s`, x - 6, h - 6);
    }

    // Playhead
    ctx.strokeStyle = 'rgba(255,129,51,0.75)';
    ctx.beginPath(); ctx.moveTo(tx(this.currentTime), pad.t); ctx.lineTo(tx(this.currentTime), h - pad.b); ctx.stroke();

    // Base keyframe curve (blue)
    if (kfVals.length && prop.exprEnabled) {
      ctx.strokeStyle = 'rgba(77,166,255,0.55)'; ctx.lineWidth = 1.4; ctx.setLineDash([4, 3]);
      ctx.beginPath();
      kfVals.forEach((v, i) => { const x = tx((i / samples) * dur), y = ty(v); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Final evaluated curve (amber for value, emerald for speed, violet when expression active!)
    ctx.strokeStyle = prop.exprEnabled ? '#a78bfa' : (this.curveMode === 'speed' ? '#34d399' : '#ff8133');
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    vals.forEach((v, i) => { const x = tx((i / samples) * dur), y = ty(v); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
    ctx.stroke();

    // Save mapping for dragging keyframes
    this._curveMap = { pad, pw, ph, dur, minV, maxV, prop, w, h };

    if (this.curveMode === 'value') {
      for (const k of prop.keyframes || []) {
        const kv = Array.isArray(k.v) ? (k.v[0] ?? 0) : Number(k.v) || 0;
        const kx = tx(k.t), ky = ty(kv);
        ctx.fillStyle = '#ff8133';
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(kx, ky, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    }
    el('curveInfo').textContent = `${this.curveMode === 'speed' ? (prop.spatial ? '空间路径实际速率 (u/s)' : '数值变化率') : '数值曲线'} · ${prop.exprEnabled ? '含表达式最终求值(紫线)' : '可拖动圆点编辑关键帧'}`;
  }

  _bindCurveCanvas() {
    const canvas = el('curveCanvas');
    let dragKf = null;
    canvas.addEventListener('pointerdown', (e) => {
      const m = this._curveMap; if (!m || this.curveMode !== 'value') return;
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left, py = e.clientY - rect.top;
      for (const k of m.prop.keyframes || []) {
        const kv = Array.isArray(k.v) ? (k.v[0] ?? 0) : Number(k.v) || 0;
        const kx = m.pad.l + (k.t / m.dur) * m.pw;
        const ky = m.pad.t + (1 - (kv - m.minV) / (m.maxV - m.minV)) * m.ph;
        if (Math.hypot(px - kx, py - ky) < 10) { dragKf = k; this.pushUndo(`cv_${k.id}`); canvas.setPointerCapture(e.pointerId); return; }
      }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!dragKf || !this._curveMap) return;
      const m = this._curveMap;
      const rect = canvas.getBoundingClientRect();
      const px = clamp(e.clientX - rect.left - m.pad.l, 0, m.pw);
      const py = clamp(e.clientY - rect.top - m.pad.t, 0, m.ph);
      dragKf.t = (px / m.pw) * m.dur;
      const newVal = m.minV + (1 - py / m.ph) * (m.maxV - m.minV);
      if (Array.isArray(dragKf.v)) dragKf.v[0] = newVal; else dragKf.v = newVal;
      sortKeyframes(m.prop);
      this.drawCurveEditor();
      this.renderFrame();
    });
    canvas.addEventListener('pointerup', () => { if (dragKf) { dragKf = null; this.undo.endTransaction(); this.renderTimeline(); } });
  }

  // ---------- Procedural Node Graph (SVG) ----------
  renderNodeGraph() {
    const svg = el('nodeSvg');
    const ng = this.project.nodeGraphs[0];
    if (!ng) return;
    const hero = getLayer(this.comp, 'layer_hero');
    const evalRes = evaluateNodeGraph(ng, this.currentTime, {
      heroText: hero ? (getLayer(this.comp, hero.data?.sourceLayerId)?.data?.text || hero.data?.textChar || '钟') : '钟',
      heroDepth: hero ? Number(evalProp(this.comp, hero, 'data.extrudeDepth', this.currentTime)) : 0.85,
      heroBevel: hero ? Number(evalProp(this.comp, hero, 'data.bevelSize', this.currentTime)) : 0.055,
      fieldStrength: hero?.fields?.[0] ? Number(evalProp(this.comp, hero, 'fields.0.strength', this.currentTime)) : 0,
    });

    const nodeW = 158, hdrH = 20, portH = 14;
    const portPos = (node, portId, isOut) => {
      const def = NODE_DEFS[node.type] || NODE_DEFS.rect;
      const list = isOut ? def.outputs : def.inputs;
      const idx = Math.max(0, list.findIndex(p => p.id === portId));
      return { x: node.x + (isOut ? nodeW : 0), y: node.y + hdrH + 11 + idx * portH };
    };

    const NS = 'http://www.w3.org/2000/svg';
    const mk = (tag, attrs = {}) => {
      const el2 = document.createElementNS(NS, tag);
      for (const [k, v] of Object.entries(attrs)) el2.setAttribute(k, v);
      return el2;
    };
    svg.setAttribute('viewBox', '0 0 900 206');
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    svg.innerHTML = '';

    // Wires first
    for (const ed of ng.edges || []) {
      const nA = ng.nodes.find(n => n.id === ed.fromNode);
      const nB = ng.nodes.find(n => n.id === ed.toNode);
      if (!nA || !nB) continue;
      const pA = portPos(nA, ed.fromPort, true);
      const pB = portPos(nB, ed.toPort, false);
      const pDef = (NODE_DEFS[nA.type]?.outputs || []).find(p => p.id === ed.fromPort);
      const color = PORT_TYPES[pDef?.type || 'geometry']?.color || '#34d399';
      const dx = Math.max(40, Math.abs(pB.x - pA.x) * 0.45);
      const path = mk('path', {
        d: `M${pA.x},${pA.y} C${pA.x + dx},${pA.y} ${pB.x - dx},${pB.y} ${pB.x},${pB.y}`,
        fill: 'none', stroke: color, 'stroke-width': 2.2, 'stroke-opacity': 0.85,
        style: 'cursor:pointer',
      });
      path.onclick = () => {
        this.pushUndo();
        disconnectInput(ng, ed.toNode, ed.toPort);
        this.renderNodeGraph();
        this.renderer.invalidateCaches();
        this.renderFrame();
        showToast('已断开连线');
      };
      svg.appendChild(path);
    }

    // Nodes
    for (const nd of ng.nodes || []) {
      const def = NODE_DEFS[nd.type] || NODE_DEFS.rect;
      const rows = Math.max(def.inputs.length, def.outputs.length, 1);
      const h = hdrH + rows * portH + 21;
      const isSel = this.selectedNodeIds.has(nd.id);
      const g = mk('g', { transform: `translate(${nd.x},${nd.y})` });
      g.appendChild(mk('rect', { width: nodeW, height: h, rx: 5, fill: '#171b23', stroke: isSel ? '#ff8133' : '#303848', 'stroke-width': isSel ? 2 : 1 }));
      const hdr = mk('rect', { width: nodeW, height: hdrH, rx: 5, fill: nd.type.startsWith('output') ? '#2c221b' : '#202634' });
      g.appendChild(hdr);
      const title = mk('text', { x: 8, y: 14, fill: '#eef2f7', 'font-size': 10.5, 'font-weight': 600, style: 'cursor:grab;user-select:none' });
      title.textContent = nd.label || def.label;
      g.appendChild(title);

      // Live summary badge
      const sum = evalRes.summaries[nd.id] || '';
      const sumTxt = mk('text', { x: 8, y: h - 6, fill: evalRes.errors[nd.id] ? '#fca5a5' : '#6ee7b7', 'font-size': 9, 'font-family': 'monospace' });
      sumTxt.textContent = sum.slice(0, 24);
      g.appendChild(sumTxt);

      // Drag node header
      hdr.onpointerdown = (e) => {
        e.stopPropagation();
        if (!e.shiftKey) this.selectedNodeIds.clear();
        this.selectedNodeIds.add(nd.id);
        this.pushUndo(`nd_${nd.id}`);
        const sx = e.clientX, sy = e.clientY, ox = nd.x, oy = nd.y;
        const onMove = (ev) => { nd.x = ox + (ev.clientX - sx); nd.y = oy + (ev.clientY - sy); this.renderNodeGraph(); };
        const onUp = () => { window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); this.undo.endTransaction(); };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      };

      // Ports
      def.inputs.forEach((p, idx) => {
        const y = hdrH + 11 + idx * portH;
        const col = PORT_TYPES[p.type]?.color || '#94a3b8';
        const dot = mk('circle', { cx: 0, cy: y, r: 4.5, fill: col, stroke: '#0b0d11', 'stroke-width': 1.4, style: 'cursor:crosshair' });
        dot.onpointerup = () => {
          if (this._wireDrag) {
            this.pushUndo();
            connectNodes(ng, this._wireDrag.nodeId, this._wireDrag.portId, nd.id, p.id);
            this._wireDrag = null;
            this.renderer.invalidateCaches();
            this.renderNodeGraph();
            this.renderFrame();
            showToast(`已连接 → ${nd.label}.${p.label}`);
          }
        };
        g.appendChild(dot);
        const lb = mk('text', { x: 8, y: y + 3, fill: '#b6c0d0', 'font-size': 9.5 });
        lb.textContent = p.label;
        g.appendChild(lb);
      });
      def.outputs.forEach((p, idx) => {
        const y = hdrH + 11 + idx * portH;
        const col = PORT_TYPES[p.type]?.color || '#34d399';
        const dot = mk('circle', { cx: nodeW, cy: y, r: 4.5, fill: col, stroke: '#0b0d11', 'stroke-width': 1.4, style: 'cursor:crosshair' });
        dot.onpointerdown = (e) => {
          e.stopPropagation();
          this._wireDrag = { nodeId: nd.id, portId: p.id };
          el('nodeStatus').textContent = `正在从「${nd.label}.${p.label}」连线… 松开在目标输入端口上`;
        };
        g.appendChild(dot);
        const lb = mk('text', { x: nodeW - 8, y: y + 3, fill: '#d6deeb', 'font-size': 9.5, 'text-anchor': 'end' });
        lb.textContent = p.label;
        g.appendChild(lb);
      });

      svg.appendChild(g);
    }

    svg.onpointerup = () => {
      if (this._wireDrag) {
        this._wireDrag = null;
        el('nodeStatus').textContent = '拖拽端口连线，点击连线断开，拖动节点调整布局';
      }
    };
  }

  // ---------- Keyboard Shortcuts (never hijack inputs!) ----------
  _bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') { e.preventDefault(); this.togglePlay(); }
      else if (e.code === 'F9') { e.preventDefault(); this.applyEasyEaseSelected(); }
      else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.code === 'KeyC') { e.preventDefault(); this.precomposeSelectedLayer(); }
      else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.code === 'KeyZ') { e.preventDefault(); this.doRedo(); }
      else if ((e.ctrlKey || e.metaKey) && e.code === 'KeyY') { e.preventDefault(); this.doRedo(); }
      else if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); this.doUndo(); }
      else if ((e.ctrlKey || e.metaKey) && e.code === 'KeyD') { e.preventDefault(); this.duplicateSelectedLayer(); }
      else if (e.code === 'Delete' || e.code === 'Backspace') {
        if (this.selectedKfKeys.size) this.deleteSelectedKeyframes();
      } else if (e.code === 'Home') this.seekTo(0);
      else if (e.code === 'End') this.seekTo(this.comp.duration);
      else if (e.code === 'KeyJ') this.jumpKeyframe(-1);
      else if (e.code === 'KeyK') this.jumpKeyframe(1);
      else if (e.code === 'KeyV') document.querySelector('[data-tool="select"]')?.click();
      else if (e.code === 'KeyW') document.querySelector('[data-tool="rotate"]')?.click();
      else if (e.code === 'KeyR') document.querySelector('[data-tool="scale"]')?.click();
      else if (e.code === 'KeyY') document.querySelector('[data-tool="anchor"]')?.click();
    });
  }
}
