// 画布视图：WebGL2 呈现、2D 覆盖层（选择框 / 手柄 / 运动路径 / 路径节点 / 蒙版 / 场 / 灯光 / 摄像机 / 图钉）与画布交互
import { transformPoint, mat4Invert, clamp, DEG } from '../core/util.js';
import { evalKeyframes, findKeyframeIndex, cloneValue } from '../core/property.js';
import { FIELD_TYPE_NAMES, resolveField } from '../core/fields.js';
import { addLayer, createShapeItem } from '../core/project.js';
import { fmtNum } from './widgets.js';

const COL = {
  sel: '#ffb454', selSoft: 'rgba(255,180,84,0.22)', cyan: '#6cc7ff', handleFill: '#fff7e8', handleStroke: '#3a2a12',
  anchor: '#ffd166', path: '#7fd0ff', mask: '#ff8a5c', pin: '#ff6b8b', field: '#5fd6cc', cam: '#f2c14e', light: '#ffe08a', null: '#a8b2c8'
};

export class CanvasView {
  constructor(app) {
    this.app = app;
    this.dom = app.dom;
    this.fit = 1; this.disp = 1; this.frameW = 0; this.frameH = 0;
    this._laidOut = false;
    this.pen = null;
    this.drag = null;
    this.selectedVertex = null;
    this.hitItems = [];
    this.pathHits = [];
    this.marquee = null;
    this._ro = null;
    this._errShown = false;
  }

  bind() {
    const vp = this.dom.stageViewport;
    vp.addEventListener('pointerdown', (e) => this.onPointerDown(e));
    vp.addEventListener('wheel', (e) => this.onWheel(e), { passive: false });
    vp.addEventListener('dblclick', (e) => this.onDblClick(e));
    vp.addEventListener('contextmenu', (e) => e.preventDefault());
    vp.addEventListener('pointermove', (e) => this.onHover(e));
    if (window.ResizeObserver) {
      this._ro = new ResizeObserver(() => { this.layout(); this.renderNow(); this.drawOverlay(); });
      this._ro.observe(vp);
    }
    window.addEventListener('resize', () => { this.layout(); this.renderNow(); this.drawOverlay(); });
  }

  // ---------- 布局 / 坐标 ----------
  onCompChanged() {
    const comp = this.app.comp; if (!comp) return;
    this._laidOut = false;
    this.pen = null; this.drag = null; this.selectedVertex = null;
    this.layout();
    this.updatePenHint();
  }
  layout() {
    const comp = this.app.comp; if (!comp) return;
    const vp = this.dom.stageViewport;
    const vw = Math.max(50, vp.clientWidth), vh = Math.max(50, vp.clientHeight);
    const w = comp.width, h = comp.height;
    const fit = clamp(Math.min((vw - 30) / w, (vh - 30) / h), 0.03, 3);
    const view = this.app.view;
    const zoom = clamp(view.zoom || 1, 0.15, 8);
    const disp = fit * zoom;
    const fw = w * disp, fh = h * disp;
    const left = (vw - fw) / 2 + (view.panX || 0);
    const top = (vh - fh) / 2 + (view.panY || 0);
    this.fit = fit; this.disp = disp; this.frameW = fw; this.frameH = fh;
    this.left = left; this.top = top; this.vw = vw; this.vh = vh;
    const fr = this.dom.canvasFrame;
    fr.style.left = left + 'px'; fr.style.top = top + 'px'; fr.style.width = fw + 'px'; fr.style.height = fh + 'px';
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    // 覆盖层分辨率（CSS 像素 × dpr）
    const ov = this.dom.overlay;
    let oScale = Math.max(1, dpr);
    let ow = Math.max(8, Math.round(fw * oScale)), oh = Math.max(8, Math.round(fh * oScale));
    if (ow > 3200) { const k = 3200 / ow; ow = 3200; oh = Math.round(oh * k); }
    if (ov.width !== ow || ov.height !== oh) { ov.width = ow; ov.height = oh; }
    this.overlayScale = ov.width / Math.max(1, fw);
    // 呈现画布：与合成同比例；上限 3200 宽，4K 窗口下也能以 1.5× 以上分辨率原生渲染
    const cv = this.dom.view;
    let bw = clamp(Math.round(fw * Math.max(1, dpr)), 16, 3200);
    let bh = Math.max(16, Math.round(bw * h / w));
    bw = Math.max(16, Math.round(bh * w / h));
    if (cv.width !== bw || cv.height !== bh) { cv.width = bw; cv.height = bh; }
    if (this.app.ui && this.app.ui.curve) this.app.ui.curve.resize && this.app.ui.curve.resize();
    this._laidOut = true;
    if (this.dom.zoomLabel) this.dom.zoomLabel.textContent = Math.round(zoom * 100) + '%';
  }
  compToFrame(p) { return [p[0] * this.disp, p[1] * this.disp]; }
  frameToComp(p) { return [p[0] / this.disp, p[1] / this.disp]; }
  eventFrame(e) {
    const r = this.dom.canvasFrame.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }
  eventComp(e) {
    const f = this.eventFrame(e);
    return [f[0] / this.disp, f[1] / this.disp];
  }
  zoomBy(factor, vx = null, vy = null) {
    const comp = this.app.comp; if (!comp) return;
    const view = this.app.view;
    if (!this._laidOut) this.layout();
    const z0 = view.zoom || 1;
    const z1 = clamp(z0 * factor, 0.15, 8);
    if (Math.abs(z1 - z0) < 1e-6) return;
    // 以视口内点 (vx,vy) 为锚点；默认视口中心
    const ax = vx == null ? this.vw / 2 : vx, ay = vy == null ? this.vh / 2 : vy;
    const cxComp = (ax - this.left) / this.disp, cyComp = (ay - this.top) / this.disp;
    view.zoom = z1;
    this.layout();
    // 保持锚点处的合成坐标不动：通过调整 pan
    const sx = this.left + cxComp * this.disp, sy = this.top + cyComp * this.disp;
    view.panX += ax - sx; view.panY += ay - sy;
    this.layout();
    this.renderNow();
    this.drawOverlay();
    this.app.updateTransport();
  }
  onWheel(e) {
    const comp = this.app.comp; if (!comp) return;
    e.preventDefault();
    const r = this.dom.stageViewport.getBoundingClientRect();
    const vx = e.clientX - r.left, vy = e.clientY - r.top;
    if (e.ctrlKey || e.metaKey || e.altKey) {
      this.zoomBy(e.deltaY < 0 ? 1.12 : 1 / 1.12, vx, vy);
      return;
    }
    const view = this.app.view;
    const k = e.shiftKey ? 1 : 0.6;
    if (e.shiftKey) view.panX -= e.deltaY; else { view.panX -= e.deltaX; view.panY -= e.deltaY; }
    view.panX = clamp(view.panX, -this.frameW * 2, this.frameW * 2);
    view.panY = clamp(view.panY, -this.frameH * 2, this.frameH * 2);
    void k;
    this.layout(); this.drawOverlay();
  }

  // ---------- WebGL 呈现 ----------
  renderNow() {
    const app = this.app, comp = app.comp; if (!comp) return;
    if (!this._laidOut) this.layout();
    const t0 = performance.now();
    try {
      app.renderer.render(app.host, comp, app.time);
      this._errShown = false;
    } catch (e) {
      if (!this._errShown) { console.error('渲染失败', e); app.toast('渲染失败：' + (e && e.message ? e.message : e), 'err', 3600); this._errShown = true; }
    }
    app._status.renderMs = performance.now() - t0;
    const empty = comp.layers.length === 0;
    this.dom.stageEmpty.classList.toggle('hidden', !empty);
    this.dom.canvasBadge.textContent = `${comp.width}×${comp.height} · ${comp.fps}fps · ${app.time.toFixed(2)}s`;
    if (this.dom.statusRender) this.dom.statusRender.textContent = `WebGL2 · ${app._status.renderMs.toFixed(1)} ms`;
  }

  // ---------- 环境查询 ----------
  env() { return this.app.host.env(); }
  world(layer, t = this.app.time, env = null) {
    return this.app.host.worldMatrix(layer, this.app.comp, t, env || this.env());
  }
  is3D(layer) {
    return !!(layer.threeD || (layer.type === 'shape' && layer.extrude?.enabled) || (layer.type === 'text' && layer.text?.extrude?.enabled) || layer.type === 'solid3d' || layer.type === 'particles' ||
      (layer.type === 'shape' && layer.extrude?.enabled));
  }
  camera(t = this.app.time) { return this.app.host.evalCamera(this.app.comp, t, this.env()); }
  projectToComp(cam, worldPt) {
    const m = cam.viewProj, x = worldPt[0], y = worldPt[1], z = worldPt[2] || 0;
    const cw = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (cw <= 1e-3) return null;
    const cx = (m[0] * x + m[4] * y + m[8] * z + m[12]) / cw;
    const cy = (m[1] * x + m[5] * y + m[9] * z + m[13]) / cw;
    const comp = this.app.comp;
    return [(cx * 0.5 + 0.5) * comp.width, (1 - (cy * 0.5 + 0.5)) * comp.height];
  }
  layerBounds(layer) {
    const app = this.app, comp = app.comp;
    return app.host.localBounds(layer, comp, app.time, this.env());
  }
  // 计算图层在画布坐标系（覆盖层本地 CSS 像素）下的几何信息
  frameGeom(layer) {
    const app = this.app, comp = app.comp, t = app.time, env = this.env();
    const type = layer.type;
    if (type === 'camera' || type === 'light' || type === 'null') {
      const w = this.world(layer, t, env);
      const a = app.evalProp(layer.transform.anchor, layer);
      const c = transformPoint(w, [a[0], a[1], a[2] || 0]);
      const f = this.compToFrame(c);
      return { kind: 'gizmo', corners: null, center: f, anchor: f, comp: c, angle: 0 };
    }
    if (type === 'field') {
      const w = this.world(layer, t, env);
      const a = app.evalProp(layer.transform.anchor, layer);
      const c = transformPoint(w, [a[0], a[1], a[2] || 0]);
      const r = resolveField(comp, layer, t, env);
      const rad = Math.max(4, r ? r.radius : app.evalProp(layer.field.radius, layer));
      const f = this.compToFrame(c);
      // 沿 X 方向世界向量映射求画面半径
      const e = 0.01;
      const p1 = transformPoint(w, [a[0] + e, a[1], a[2] || 0]);
      const scale = Math.hypot(p1[0] - c[0], p1[1] - c[1]) / e;
      return { kind: 'field', corners: null, center: f, anchor: f, comp: c, radius: rad * scale * this.disp, resolved: r };
    }
    if (this.is3D(layer)) {
      const cam = this.camera(t);
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, any = false;
      const add = (p) => { const q = this.projectToComp(cam, p); if (!q) return; any = true; const f = this.compToFrame(q); x0 = Math.min(x0, f[0]); y0 = Math.min(y0, f[1]); x1 = Math.max(x1, f[0]); y1 = Math.max(y1, f[1]); };
      let mesh = null;
      try { mesh = app.host.evalMeshLayer(layer, comp, t, env); } catch (e) { mesh = null; }
      if (mesh && mesh.mesh && mesh.mesh.positions && mesh.mesh.positions.length) {
        const pos = mesh.mesh.positions, n = pos.length;
        const step = Math.max(3, Math.floor(n / 3 / 120) * 3);
        for (let i = 0; i < n; i += step) add(transformPoint(mesh.world, [pos[i], pos[i + 1], pos[i + 2]]));
      } else {
        // 粒子或其它：用局部包围盒 8 角投影
        const b = this.layerBounds(layer) || { x: -80, y: -80, w: 160, h: 160 };
        const w = this.world(layer, t, env);
        const zs = (b.z != null) ? [b.z, b.z + (b.d || 0)] : [0];
        for (const z of zs) for (const xx of [b.x, b.x + b.w]) for (const yy of [b.y, b.y + b.h]) add(transformPoint(w, [xx, yy, z]));
      }
      if (!any) return { kind: 'offscreen', corners: null, center: [-9999, -9999], anchor: [-9999, -9999] };
      return { kind: '3d', corners: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], box: [x0, y0, x1 - x0, y1 - y0], center: [(x0 + x1) / 2, (y0 + y1) / 2], anchor: [(x0 + x1) / 2, (y0 + y1) / 2] };
    }
    // 2D
    const w = this.world(layer, t, env);
    const a = app.evalProp(layer.transform.anchor, layer);
    let b = null;
    try { b = this.layerBounds(layer); } catch (e) { b = null; }
    if (!b) b = { x: -50, y: -30, w: 100, h: 60 };
    const cornersComp = [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]].map(p => transformPoint(w, [p[0], p[1], 0]));
    const corners = cornersComp.map(p => this.compToFrame(p));
    const anchorComp = transformPoint(w, [a[0], a[1], a[2] || 0]);
    const anchor = this.compToFrame(anchorComp);
    const center = [(corners[0][0] + corners[2][0]) / 2, (corners[0][1] + corners[2][1]) / 2];
    return { kind: '2d', corners, cornersComp, anchor, anchorComp, center, angle: 0 };
  }

  // ---------- 覆盖层绘制 ----------
  drawOverlay() {
    const app = this.app, comp = app.comp; if (!comp) return;
    if (!this._laidOut || !this.frameW) this.layout();
    const ov = this.dom.overlay;
    const ctx = ov.getContext('2d');
    const s = this.overlayScale || 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, ov.width, ov.height);
    ctx.setTransform(s, 0, 0, s, 0, 0);
    const W = this.frameW, H = this.frameH, f = this.compToFrame.bind(this);
    this.hitItems = []; this.pathHits = [];
    const t = app.time, env = this.env();
    ctx.font = '11px "Microsoft YaHei UI", "Microsoft YaHei", sans-serif';
    ctx.textBaseline = 'middle';

    if (app.showGrid) {
      ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.09)'; ctx.lineWidth = 1;
      const step = 100 * this.disp;
      for (let x = step; x < W; x += step) { ctx.beginPath(); ctx.moveTo(Math.round(x) + .5, 0); ctx.lineTo(Math.round(x) + .5, H); ctx.stroke(); }
      for (let y = step; y < H; y += step) { ctx.beginPath(); ctx.moveTo(0, Math.round(y) + .5); ctx.lineTo(W, Math.round(y) + .5); ctx.stroke(); }
      ctx.restore();
    }
    // 合成边界内框
    ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 1; ctx.strokeRect(0.5, 0.5, W - 1, H - 1);

    const selLayers = comp.layers.filter(l => app.sel.has(l.id));
    const primary = app.primaryLayer();
    const showCtl = app.showControls;

    // 1) 所有可见场 / 灯光 / 摄像机 / 空对象图标（未选中也显示小图标）
    for (const layer of comp.layers) {
      if (layer.visible === false) continue;
      const selected = app.sel.has(layer.id);
      if (layer.type === 'field') this._drawField(ctx, layer, selected, t, env);
      else if (layer.type === 'light') this._drawLight(ctx, layer, selected, t, env);
      else if (layer.type === 'camera') this._drawCamera(ctx, layer, selected, t, env);
      else if (layer.type === 'null' && selected) this._drawNull(ctx, layer, selected, t, env);
    }

    // 2) 选中图层：蒙版轮廓、运动路径、图钉、选择框
    for (const layer of selLayers) {
      if (layer.visible === false) continue;
      const isPrimary = layer.id === app.primaryId;
      // 蒙版轮廓
      if (showCtl || app.tool === 'path') this._drawMasks(ctx, layer, isPrimary, t, env);
      // 运动路径
      if (isPrimary && showCtl) this._drawMotionPath(ctx, layer, t, env);
      // 图钉
      if (this._hasPins(layer) && (isPrimary || showCtl)) this._drawPins(ctx, layer, t, env);
    }
    // 选择框 + 手柄
    for (const layer of selLayers) {
      if (layer.visible === false) continue;
      if (layer.type === 'field' || layer.type === 'light' || layer.type === 'camera' || layer.type === 'null') continue;
      const isPrimary = layer.id === app.primaryId;
      this._drawSelection(ctx, layer, isPrimary, showCtl);
    }
    // 编辑中的路径节点
    if (app.tool === 'path') this._drawEditPath(ctx, primary);

    // 钢笔草稿
    if (this.pen && this.pen.layerId) this._drawPenDraft(ctx);

    // 框选矩形
    if (this.marquee) {
      const m = this.marquee;
      const x = Math.min(m.x0, m.x1), y = Math.min(m.y0, m.y1), w = Math.abs(m.x1 - m.x0), h = Math.abs(m.y1 - m.y0);
      ctx.save(); ctx.fillStyle = 'rgba(255,180,84,0.12)'; ctx.strokeStyle = 'rgba(255,180,84,0.85)'; ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]); ctx.fillRect(x, y, w, h); ctx.strokeRect(x + .5, y + .5, w, h); ctx.restore();
    }
  }

  _drawLabel(ctx, text, x, y, color = '#dbe3f2', bg = 'rgba(10,13,19,0.72)') {
    const w = ctx.measureText(text).width;
    ctx.save();
    ctx.fillStyle = bg; ctx.beginPath();
    const rx = x, ry = y - 8, rw = w + 10, rh = 16, r = 3;
    ctx.moveTo(rx + r, ry); ctx.lineTo(rx + rw - r, ry); ctx.quadraticCurveTo(rx + rw, ry, rx + rw, ry + r); ctx.lineTo(rx + rw, ry + rh - r); ctx.quadraticCurveTo(rx + rw, ry + rh, rx + rw - r, ry + rh); ctx.lineTo(rx + r, ry + rh); ctx.quadraticCurveTo(rx, ry + rh, rx, ry + rh - r); ctx.lineTo(rx, ry + r); ctx.quadraticCurveTo(rx, ry, rx + r, ry); ctx.fill();
    ctx.fillStyle = color; ctx.fillText(text, rx + 5, ry + 8); ctx.restore();
  }

  _drawSelection(ctx, layer, isPrimary, showCtl) {
    const app = this.app;
    const g = this.frameGeom(layer);
    if (g.kind === 'offscreen') return;
    const selColor = isPrimary ? COL.sel : 'rgba(255,180,84,0.65)';
    ctx.save();
    ctx.lineWidth = 1.25; ctx.strokeStyle = selColor;
    if (g.kind === '2d') {
      const c = g.corners;
      ctx.beginPath(); ctx.moveTo(c[0][0], c[0][1]); for (let i = 1; i < 4; i++) ctx.lineTo(c[i][0], c[i][1]); ctx.closePath(); ctx.stroke();
      if (isPrimary) {
        // 边中点缩放手柄
        for (let i = 0; i < 4; i++) {
          const a = c[i], b = c[(i + 1) % 4]; const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
          ctx.save(); ctx.translate(mx, my);
          const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
          ctx.rotate(ang); ctx.fillStyle = COL.handleFill; ctx.strokeStyle = COL.handleStroke; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.rect(-4, -2.5, 8, 5); ctx.fill(); ctx.stroke(); ctx.restore();
        }
        // 角手柄
        for (let i = 0; i < 4; i++) {
          ctx.fillStyle = COL.handleFill; ctx.strokeStyle = COL.handleStroke; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.rect(c[i][0] - 4, c[i][1] - 4, 8, 8); ctx.fill(); ctx.stroke();
        }
        if (showCtl) {
          // 旋转手柄
          const topMid = [(c[0][0] + c[1][0]) / 2, (c[0][1] + c[1][1]) / 2];
          let nx = topMid[0] - g.center[0], ny = topMid[1] - g.center[1]; const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
          const rh = [topMid[0] + nx * 26, topMid[1] + ny * 26];
          ctx.beginPath(); ctx.moveTo(topMid[0], topMid[1]); ctx.lineTo(rh[0], rh[1]); ctx.strokeStyle = selColor; ctx.stroke();
          ctx.beginPath(); ctx.arc(rh[0], rh[1], 4.5, 0, Math.PI * 2); ctx.fillStyle = COL.handleFill; ctx.fill(); ctx.strokeStyle = COL.handleStroke; ctx.stroke();
          // 锚点（十字）
          this._drawAnchorCross(ctx, g.anchor[0], g.anchor[1], COL.anchor);
        }
      }
    } else if (g.kind === '3d') {
      const b = g.box;
      ctx.setLineDash([5, 4]); ctx.strokeRect(b[0], b[1], b[2], b[3]); ctx.setLineDash([]);
      if (isPrimary && showCtl) {
        ctx.beginPath(); ctx.moveTo(g.center[0] - 7, g.center[1]); ctx.lineTo(g.center[0] + 7, g.center[1]); ctx.moveTo(g.center[0], g.center[1] - 7); ctx.lineTo(g.center[0], g.center[1] + 7); ctx.strokeStyle = COL.anchor; ctx.stroke();
      }
    }
    ctx.restore();
    if (isPrimary) {
      // 在框上方显示名称与尺寸
      let topY = 0, leftX = 0;
      if (g.kind === '2d') { leftX = Math.min(...g.corners.map(p => p[0])); topY = Math.min(...g.corners.map(p => p[1])); }
      else { leftX = g.box[0]; topY = g.box[1]; }
      const b = this.layerBounds(layer);
      const info = b ? `${Math.round(b.w)}×${Math.round(b.h)}` : '';
      this._drawLabel(ctx, `${layer.name}${info ? ' · ' + info : ''}`, clamp(leftX, 2, this.frameW - 120), clamp(topY - 10, 12, this.frameH - 6), '#ffe0b0');
    }
  }

  _drawAnchorCross(ctx, x, y, color) {
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x, y, 6.5, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 10, y); ctx.lineTo(x + 10, y); ctx.moveTo(x, y - 10); ctx.lineTo(x, y + 10); ctx.stroke();
    ctx.restore();
  }

  _drawMasks(ctx, layer, isPrimary, t, env) {
    const app = this.app; if (!layer.masks || !layer.masks.length) return;
    const w = this.world(layer, t, env);
    ctx.save();
    for (const mask of layer.masks) {
      if (mask.enabled === false) continue;
      let cont = null;
      try { cont = app.host.evalMaskContours(layer, mask, app.comp, t, env); } catch (e) { cont = null; }
      const cs = Array.isArray(cont) ? cont : (cont && cont.contours ? cont.contours : []);
      if (!cs.length) continue;
      const editing = isPrimary && app.tool === 'path' && app.pathTarget && app.pathTarget.kind === 'mask' && app.pathTarget.id === mask.id && mask.shape === 'path';
      ctx.strokeStyle = editing ? COL.sel : COL.mask; ctx.lineWidth = 1.25; ctx.setLineDash(mask.mode === 'subtract' ? [5, 4] : (mask.mode === 'intersect' ? [2, 3] : []));
      for (const c of cs) {
        if (!c.vertices || c.vertices.length < 2) continue;
        ctx.beginPath();
        for (let i = 0; i < c.vertices.length; i++) {
          const v0 = c.vertices[i], v1 = c.vertices[(i + 1) % c.vertices.length];
          if (!c.closed && i === c.vertices.length - 1) break;
          const p0 = this.compToFrame(transformPoint(w, [v0.v[0], v0.v[1], 0]));
          const p1 = this.compToFrame(transformPoint(w, [v0.v[0] + v0.out[0], v0.v[1] + v0.out[1], 0]));
          const p2 = this.compToFrame(transformPoint(w, [v1.v[0] + v1.in[0], v1.v[1] + v1.in[1], 0]));
          const p3 = this.compToFrame(transformPoint(w, [v1.v[0], v1.v[1], 0]));
          if (i === 0) ctx.moveTo(p0[0], p0[1]);
          ctx.bezierCurveTo(p1[0], p1[1], p2[0], p2[1], p3[0], p3[1]);
        }
        if (c.closed) ctx.closePath();
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  _drawMotionPath(ctx, layer, t, env) {
    const app = this.app;
    const prop = layer.transform.position;
    const kfs = prop.keyframes || [];
    if (!kfs.length) return;
    const startT = layer.startTime || 0;
    const t0 = startT + kfs[0].t, t1 = startT + kfs[kfs.length - 1].t;
    const anchorProp = layer.transform.anchor;
    const evWorldAnchor = (tt) => {
      const w = this.world(layer, tt, this.env());
      const a = app.host.evalProp(anchorProp, layer, app.comp, tt - startT, this.env());
      return transformPoint(w, [a[0], a[1], a[2] || 0]);
    };
    const segs = kfs.length - 1;
    ctx.save();
    ctx.strokeStyle = 'rgba(108,199,255,0.9)'; ctx.lineWidth = 1.5; ctx.setLineDash([]);
    ctx.beginPath();
    let first = true;
    const total = Math.max(24, Math.min(360, segs * 26));
    if (t1 - t0 < 1e-4) {
      const p = this.compToFrame(evWorldAnchor(t0)); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0] + .01, p[1]);
    } else {
      for (let i = 0; i <= total; i++) {
        const tt = t0 + (t1 - t0) * (i / total);
        const cc = evWorldAnchor(tt); const p = this.compToFrame(cc);
        if (first) { ctx.moveTo(p[0], p[1]); first = false; } else ctx.lineTo(p[0], p[1]);
      }
    }
    ctx.stroke();
    // 关键帧点与空间手柄
    const pmAt = (tt) => {
      const e2 = this.env();
      return app.host.parentMatrix(layer, app.comp, tt, e2);
    };
    for (let ki = 0; ki < kfs.length; ki++) {
      const kf = kfs[ki];
      const tk = startT + kf.t;
      const wMat = this.world(layer, tk, this.env());
      const aVal = app.host.evalProp(anchorProp, layer, app.comp, kf.t, this.env());
      const posWorld = transformPoint(wMat, [aVal[0], aVal[1], aVal[2] || 0]);
      const kp = this.compToFrame(posWorld);
      const selectedK = app.isKeySelected(layer.id, prop.id, kf.t);
      // 菱形
      ctx.save(); ctx.translate(kp[0], kp[1]); ctx.rotate(Math.PI / 4);
      ctx.fillStyle = selectedK ? '#ffb454' : '#7fd0ff'; ctx.strokeStyle = '#0c1420'; ctx.lineWidth = 1.25;
      ctx.fillRect(-4, -4, 8, 8); ctx.strokeRect(-4, -4, 8, 8); ctx.restore();
      this.hitItems.push({ kind: 'motionKf', layerId: layer.id, propId: prop.id, t: kf.t, x: kp[0], y: kp[1] });
      // 空间手柄
      const pm = pmAt(tk);
      const v3 = [kf.value[0] || 0, kf.value[1] || 0, kf.value[2] || 0];
      const handles = [['out', kf.spatialOut], ['in', kf.spatialIn]];
      for (const [which, sp] of handles) {
        if (!sp || sp.type !== 'bezier') continue;
        const off = sp.offset || [0, 0, 0];
        if (Math.hypot(off[0] || 0, off[1] || 0) < 0.01 && Math.abs(off[2] || 0) < 0.01) continue;
        const hc = transformPoint(pm, [v3[0] + (off[0] || 0), v3[1] + (off[1] || 0), v3[2] + (off[2] || 0)]);
        const hp = this.compToFrame(hc);
        ctx.strokeStyle = 'rgba(108,199,255,0.75)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(kp[0], kp[1]); ctx.lineTo(hp[0], hp[1]); ctx.stroke();
        ctx.beginPath(); ctx.arc(hp[0], hp[1], 3.8, 0, Math.PI * 2); ctx.fillStyle = '#0e1622'; ctx.fill(); ctx.strokeStyle = '#7fd0ff'; ctx.lineWidth = 1.5; ctx.stroke();
        this.hitItems.push({ kind: 'spatial' + which, layerId: layer.id, propId: prop.id, t: kf.t, x: hp[0], y: hp[1] });
      }
    }
    ctx.restore();
  }

  _hasPins(layer) {
    const d = layer.type === 'solid3d' ? layer.deform : (layer.type === 'text' ? layer.text?.deform : (layer.type === 'shape' ? layer.deform : null));
    return !!(d && d.pins && d.pins.length);
  }
  _pinsConfig(layer) {
    return layer.type === 'solid3d' ? layer.deform : (layer.type === 'text' ? layer.text?.deform : (layer.type === 'shape' ? layer.deform : null));
  }
  _drawPins(ctx, layer, t, env) {
    const app = this.app; const cfg = this._pinsConfig(layer); if (!cfg) return;
    const w = this.world(layer, t, env);
    const anchor = app.evalProp(layer.transform.anchor, layer);
    const a = anchor[2] || 0;
    ctx.save();
    for (let i = 0; i < cfg.pins.length; i++) {
      const pin = cfg.pins[i]; if (pin.enabled === false) continue;
      const p = app.host.evalProp(pin.position, layer, app.comp, t - (layer.startTime || 0), env);
      const c = transformPoint(w, [p[0] || 0, p[1] || 0, 0]);
      const f = this.compToFrame(c);
      const e = 0.01;
      const s1 = transformPoint(w, [(p[0] || 0) + e, p[1] || 0, 0]);
      const scale = Math.hypot(s1[0] - c[0], s1[1] - c[1]) / e;
      const rad = Math.max(8, (app.host.evalProp(pin.radius, layer, app.comp, t - (layer.startTime || 0), env) || 80) * scale * this.disp);
      ctx.strokeStyle = COL.pin; ctx.fillStyle = 'rgba(255,107,139,0.10)'; ctx.lineWidth = 1.25; ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.arc(f[0], f[1], rad, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(f[0], f[1], 4.5, 0, Math.PI * 2); ctx.fillStyle = COL.pin; ctx.fill(); ctx.strokeStyle = '#210812'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = '#ffd5de'; ctx.font = '10px "Microsoft YaHei UI", sans-serif'; ctx.fillText('图钉 ' + (i + 1), f[0] + 8, f[1] - 8);
      this.hitItems.push({ kind: 'pin', layerId: layer.id, pinId: pin.id, index: i, x: f[0], y: f[1] });
    }
    ctx.restore();
    void a;
  }

  _drawField(ctx, layer, selected, t, env) {
    const app = this.app;
    const w = this.world(layer, t, env);
    const a = app.evalProp(layer.transform.anchor, layer);
    const c = transformPoint(w, [a[0], a[1], a[2] || 0]);
    const f = this.compToFrame(c);
    const r = resolveField(app.comp, layer, t, env);
    if (!r) return;
    const e = 0.01;
    const s1 = transformPoint(w, [a[0] + e, a[1], a[2] || 0]);
    const scale = Math.max(0.001, Math.hypot(s1[0] - c[0], s1[1] - c[1]) / e);
    const rad = Math.max(4, r.radius * scale * this.disp);
    ctx.save();
    if (!selected) {
      // 未选中：只画一个小十字标记，不遮挡画面
      ctx.beginPath(); ctx.moveTo(f[0] - 6, f[1]); ctx.lineTo(f[0] + 6, f[1]); ctx.moveTo(f[0], f[1] - 6); ctx.lineTo(f[0], f[1] + 6); ctx.strokeStyle = 'rgba(95,214,204,0.55)'; ctx.lineWidth = 1.1; ctx.stroke();
      ctx.beginPath(); ctx.arc(f[0], f[1], 2, 0, Math.PI * 2); ctx.fillStyle = 'rgba(95,214,204,0.75)'; ctx.fill();
      ctx.restore();
      return;
    }
    ctx.strokeStyle = 'rgba(95,214,204,0.95)'; ctx.lineWidth = 1.6; ctx.setLineDash([6, 5]);
    ctx.beginPath(); ctx.arc(f[0], f[1], rad, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    // 距衰减
    if (r.falloff && r.falloff !== 'none' && r.falloff !== 'linear') {
      ctx.strokeStyle = 'rgba(95,214,204,0.35)'; ctx.lineWidth = 1; ctx.setLineDash([2, 4]);
      ctx.beginPath(); ctx.arc(f[0], f[1], rad * 0.5, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    }
    // 中心
    ctx.beginPath(); ctx.arc(f[0], f[1], 3.2, 0, Math.PI * 2); ctx.fillStyle = COL.field; ctx.fill();
    ctx.beginPath(); ctx.moveTo(f[0] - 8, f[1]); ctx.lineTo(f[0] + 8, f[1]); ctx.moveTo(f[0], f[1] - 8); ctx.lineTo(f[0], f[1] + 8); ctx.strokeStyle = COL.field; ctx.lineWidth = 1; ctx.stroke();
    // 方向箭头
    const dm = r.directionMode || 'radial';
    if (dm === 'direction') {
      const dir = r.direction || [1, 0]; const dl = Math.hypot(dir[0], dir[1]) || 1; const ux = dir[0] / dl, uy = dir[1] / dl;
      const L = 30;
      ctx.beginPath(); ctx.moveTo(f[0], f[1]); ctx.lineTo(f[0] + ux * L, f[1] + uy * L); ctx.strokeStyle = COL.field; ctx.lineWidth = 1.8; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(f[0] + ux * L + uy * 5, f[1] + uy * L - ux * 5); ctx.lineTo(f[0] + ux * L, f[1] + uy * L); ctx.lineTo(f[0] + ux * L - uy * 5, f[1] + uy * L + ux * 5); ctx.stroke();
    } else if (dm === 'radial') {
      const ang = (t * 0.9) % (Math.PI * 2);
      const ax = f[0] + Math.cos(ang) * rad, ay = f[1] + Math.sin(ang) * rad;
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax - Math.cos(ang) * 12, ay - Math.sin(ang) * 12); ctx.strokeStyle = 'rgba(95,214,204,0.8)'; ctx.lineWidth = 1.5; ctx.stroke();
    } else if (dm === 'tangential') {
      const rr = Math.min(rad, 60);
      ctx.beginPath(); ctx.arc(f[0], f[1], rr, -0.9, 0.9); ctx.strokeStyle = 'rgba(95,214,204,0.8)'; ctx.lineWidth = 1.6; ctx.stroke();
    }
    ctx.restore();
    const nm = FIELD_TYPE_NAMES[layer.field.fieldType] || '场';
    this._drawLabel(ctx, `${layer.name} · ${nm} · ${FIELD_TYPE_NAMES[layer.field.falloff] || ''} r=${Math.round(r.radius)}`, clamp(f[0] - 60, 4, this.frameW - 210), clamp(f[1] - rad - 10, 12, this.frameH - 6), '#a9f0e8');
  }

  _drawLight(ctx, layer, selected, t, env) {
    const app = this.app;
    const w = this.world(layer, t, env);
    const f = this.compToFrame([w[12], w[13], 0]);
    const lights = app.host.evalLights(app.comp, t, env);
    const L = lights.find(x => x.layerId === layer.id);
    ctx.save();
    if (!selected) {
      // 未选中：小圆点，不带标签
      ctx.fillStyle = 'rgba(255,224,138,0.55)';
      ctx.beginPath(); ctx.arc(f[0], f[1], 3.4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,224,138,0.45)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(f[0], f[1], 6.5, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
      return;
    }
    ctx.strokeStyle = COL.light; ctx.fillStyle = COL.light; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.arc(f[0], f[1], 6.5, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; ctx.beginPath(); ctx.moveTo(f[0] + Math.cos(a) * 9, f[1] + Math.sin(a) * 9); ctx.lineTo(f[0] + Math.cos(a) * 13, f[1] + Math.sin(a) * 13); ctx.stroke(); }
    if (L) {
      const dir = L.dir; const tip = [w[12] + dir[0] * 150, w[13] + dir[1] * 150];
      const projTip = this.is3D(layer) ? (this.projectToComp(this.camera(t), tip) || tip) : tip;
      const fp = this.compToFrame(projTip);
      ctx.setLineDash([5, 4]); ctx.strokeStyle = 'rgba(255,224,138,0.55)';
      ctx.beginPath(); ctx.moveTo(f[0], f[1]); ctx.lineTo(fp[0], fp[1]); ctx.stroke(); ctx.setLineDash([]);
    }
    ctx.restore();
    this._drawLabel(ctx, `${layer.name} · ${L && L.type === 'directional' ? '平行光' : '点光'} · ${Math.round(L ? L.intensity : 0)}`, clamp(f[0] + 14, 2, this.frameW - 160), clamp(f[1] - 12, 12, this.frameH - 6), '#ffe9b3');
    ctx.strokeStyle = COL.sel; ctx.lineWidth = 1; ctx.strokeRect(f[0] - 16, f[1] - 16, 32, 32);
  }

  _drawCamera(ctx, layer, selected, t, env) {
    const app = this.app;
    const w = this.world(layer, t, env);
    const f = this.compToFrame([w[12], w[13], 0]);
    const cam = this.camera(t);
    ctx.save();
    if (!selected) {
      // 未选中：只有一个小摄像机图标
      ctx.strokeStyle = 'rgba(242,193,78,0.55)'; ctx.fillStyle = 'rgba(242,193,78,0.5)'; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.rect(f[0] - 7, f[1] - 4.5, 10, 9); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(f[0] + 3, f[1] - 1.5); ctx.lineTo(f[0] + 8, f[1] - 4.5); ctx.lineTo(f[0] + 8, f[1] + 4.5); ctx.lineTo(f[0] + 3, f[1] + 1.5); ctx.closePath(); ctx.fill();
      ctx.restore();
      return;
    }
    ctx.strokeStyle = COL.cam; ctx.fillStyle = 'rgba(242,193,78,0.9)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.rect(f[0] - 11, f[1] - 7, 16, 14); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(f[0] + 5, f[1] - 3); ctx.lineTo(f[0] + 12, f[1] - 7); ctx.lineTo(f[0] + 12, f[1] + 7); ctx.lineTo(f[0] + 5, f[1] + 3); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(f[0] - 3, f[1], 3.2, 0, Math.PI * 2); ctx.fillStyle = '#1b1508'; ctx.fill(); ctx.stroke();
    // 视线
    const tp = this.projectToComp({ viewProj: cam.viewProj }, cam.target);
    if (tp) {
      const ft = this.compToFrame(tp);
      ctx.setLineDash([6, 5]); ctx.strokeStyle = 'rgba(242,193,78,0.45)';
      ctx.beginPath(); ctx.moveTo(f[0], f[1]); ctx.lineTo(ft[0], ft[1]); ctx.stroke(); ctx.setLineDash([]);
    }
    ctx.restore();
    const active = app.comp.activeCameraId === layer.id || (!app.comp.activeCameraId && cam.layer === layer);
    this._drawLabel(ctx, `${layer.name}${active ? ' · 当前' : ''} · ${fmtNum(cam.fovDeg, 0)}°${cam.aperture > 0.01 ? ' · 光圈 ' + fmtNum(cam.aperture, 1) : ''}`, clamp(f[0] + 16, 2, this.frameW - 190), clamp(f[1] - 10, 12, this.frameH - 6), '#ffe9b3');
    ctx.strokeStyle = COL.sel; ctx.lineWidth = 1; ctx.strokeRect(f[0] - 18, f[1] - 13, 36, 26);
  }

  _drawNull(ctx, layer, selected, t, env) {
    const app = this.app;
    const w = this.world(layer, t, env);
    const a = app.evalProp(layer.transform.anchor, layer);
    const c = transformPoint(w, [a[0], a[1], 0]);
    const f = this.compToFrame(c);
    ctx.save(); ctx.strokeStyle = selected ? COL.sel : COL.null; ctx.lineWidth = 1.4;
    ctx.strokeRect(f[0] - 10, f[1] - 10, 20, 20);
    ctx.beginPath(); ctx.moveTo(f[0] - 15, f[1]); ctx.lineTo(f[0] + 15, f[1]); ctx.moveTo(f[0], f[1] - 15); ctx.lineTo(f[0], f[1] + 15); ctx.stroke();
    ctx.restore();
    this._drawLabel(ctx, layer.name, f[0] + 14, f[1] - 12, '#d5dcec');
  }

  // ----- 路径编辑与钢笔 -----
  getEditablePath() {
    const app = this.app, layer = app.primaryLayer(); if (!layer) return null;
    if (layer.type === 'shape') {
      let item = null;
      const pt = app.pathTarget;
      if (pt && pt.layerId === layer.id && pt.kind === 'item') item = layer.shape.items.find(i => i.id === pt.id && i.type === 'path');
      if (!item) item = layer.shape.items.find(i => i.type === 'path');
      if (item) return { layer, kind: 'item', id: item.id, prop: item.path, name: item.name || '路径' };
    }
    const pt = app.pathTarget;
    if (pt && pt.layerId === layer.id && pt.kind === 'mask') {
      const mask = layer.masks.find(m => m.id === pt.id && m.shape === 'path');
      if (mask) return { layer, kind: 'mask', id: mask.id, prop: mask.path, name: mask.name || '蒙版路径' };
    }
    return null;
  }
  _evalContour(prop, layer) {
    const v = this.app.evalProp(prop, layer);
    if (!v || !Array.isArray(v.vertices)) return { closed: false, vertices: [] };
    return cloneValue('path', v);
  }
  _drawEditPath(ctx, layer) {
    const ep = this.getEditablePath(); if (!ep) return;
    const w = this.world(ep.layer, this.app.time, this.env());
    const contour = this._evalContour(ep.prop, ep.layer);
    const selIdx = this.selectedVertex && this.selectedVertex.propId === ep.prop.id ? this.selectedVertex.idx : -1;
    const P = (pt) => this.compToFrame(transformPoint(w, [pt[0], pt[1], 0]));
    ctx.save();
    // 轮廓线
    ctx.strokeStyle = COL.path; ctx.lineWidth = 1.3; ctx.setLineDash([]);
    ctx.beginPath();
    const vs = contour.vertices;
    for (let i = 0; i < vs.length; i++) {
      const v0 = vs[i], v1 = vs[(i + 1) % vs.length];
      if (!contour.closed && i === vs.length - 1) break;
      const p0 = P(v0.v), p1 = P([v0.v[0] + v0.out[0], v0.v[1] + v0.out[1]]), p2 = P([v1.v[0] + v1.in[0], v1.v[1] + v1.in[1]]), p3 = P(v1.v);
      if (i === 0) ctx.moveTo(p0[0], p0[1]);
      ctx.bezierCurveTo(p1[0], p1[1], p2[0], p2[1], p3[0], p3[1]);
    }
    if (contour.closed) ctx.closePath();
    ctx.stroke();
    // 节点与切线手柄
    for (let i = 0; i < vs.length; i++) {
      const v = vs[i]; const pv = P(v.v);
      const isSel = i === selIdx;
      if (isSel) {
        for (const which of ['in', 'out']) {
          const off = v[which] || [0, 0]; const hp = P([v.v[0] + off[0], v.v[1] + off[1]]);
          ctx.strokeStyle = 'rgba(108,199,255,0.8)'; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(pv[0], pv[1]); ctx.lineTo(hp[0], hp[1]); ctx.stroke();
          ctx.beginPath(); ctx.arc(hp[0], hp[1], 3.8, 0, Math.PI * 2); ctx.fillStyle = '#0e1622'; ctx.fill(); ctx.strokeStyle = COL.cyan; ctx.lineWidth = 1.5; ctx.stroke();
          this.pathHits.push({ kind: which, idx: i, x: hp[0], y: hp[1] });
        }
      }
      ctx.fillStyle = isSel ? COL.sel : '#e9f3ff'; ctx.strokeStyle = '#0c1420'; ctx.lineWidth = 1.2;
      if (contour.closed) { ctx.beginPath(); ctx.arc(pv[0], pv[1], 4.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      else { ctx.fillRect(pv[0] - 3.8, pv[1] - 3.8, 7.6, 7.6); ctx.strokeRect(pv[0] - 3.8, pv[1] - 3.8, 7.6, 7.6); }
      if (isSel) { ctx.beginPath(); ctx.arc(pv[0], pv[1], 7.5, 0, Math.PI * 2); ctx.strokeStyle = COL.sel; ctx.lineWidth = 1; ctx.stroke(); }
      this.pathHits.push({ kind: 'vert', idx: i, x: pv[0], y: pv[1] });
    }
    ctx.restore();
  }
  _drawPenDraft(ctx) {
    const pen = this.pen; const layer = this.app.findLayer(pen.layerId); if (!layer) return;
    const item = layer.shape.items.find(i => i.id === pen.itemId); if (!item) return;
    const contour = this._evalContour(item.path, layer);
    if (!contour.vertices.length) return;
    const w = this.world(layer, this.app.time, this.env());
    const P = (pt) => this.compToFrame(transformPoint(w, [pt[0], pt[1], 0]));
    const vs = contour.vertices;
    ctx.save();
    ctx.strokeStyle = COL.sel; ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < vs.length; i++) {
      const v0 = vs[i]; const v1 = vs[(i + 1) % vs.length]; if (i === vs.length - 1) break;
      const p0 = P(v0.v), p1 = P([v0.v[0] + v0.out[0], v0.v[1] + v0.out[1]]), p2 = P([v1.v[0] + v1.in[0], v1.v[1] + v1.in[1]]), p3 = P(v1.v);
      if (i === 0) ctx.moveTo(p0[0], p0[1]);
      ctx.bezierCurveTo(p1[0], p1[1], p2[0], p2[1], p3[0], p3[1]);
    }
    if (pen.preview) { const pp = P(pen.preview); const last = vs[vs.length - 1]; const pl = P(last.v); ctx.moveTo(pl[0], pl[1]); ctx.lineTo(pp[0], pp[1]); ctx.setLineDash([4, 4]); }
    ctx.stroke(); ctx.setLineDash([]);
    for (let i = 0; i < vs.length; i++) {
      const pv = P(vs[i].v); const first = i === 0;
      ctx.beginPath(); ctx.arc(pv[0], pv[1], first ? 5.5 : 4, 0, Math.PI * 2);
      ctx.fillStyle = first ? '#ffb454' : '#fff3df'; ctx.fill(); ctx.strokeStyle = '#1b1306'; ctx.lineWidth = 1.2; ctx.stroke();
    }
    ctx.restore();
  }
  updatePenHint() {
    const h = this.dom.penHint; if (!h) return;
    h.classList.toggle('hidden', this.app.tool !== 'pen');
  }

  // ---------- 命中测试 ----------
  hitTestFrame(fx, fy, opts = {}) {
    const app = this.app, comp = app.comp;
    const compPt = [fx / this.disp, fy / this.disp];
    const tolFrame = opts.tol || 3;
    for (let i = 0; i < comp.layers.length; i++) {
      const layer = comp.layers[i];
      if (layer.visible === false || layer.locked) continue;
      if (layer.type === 'tone') continue;
      if (layer.type === 'adjustment') {
        if (fx >= 0 && fy >= 0 && fx <= this.frameW && fy <= this.frameH) return layer;
        continue;
      }
      if (layer.type === 'camera' || layer.type === 'light' || layer.type === 'null') {
        const g = this.frameGeom(layer);
        if (Math.hypot(fx - g.center[0], fy - g.center[1]) <= 16) return layer;
        continue;
      }
      if (layer.type === 'field') {
        const g = this.frameGeom(layer);
        if (Math.hypot(fx - g.center[0], fy - g.center[1]) <= 14) return layer;
        if (Math.hypot(fx - g.center[0], fy - g.center[1]) <= g.radius) return layer;
        continue;
      }
      if (this.is3D(layer)) {
        const g = this.frameGeom(layer);
        if (g.kind === '3d' && g.box) {
          const b = g.box;
          if (fx >= b[0] - tolFrame && fx <= b[0] + b[2] + tolFrame && fy >= b[1] - tolFrame && fy <= b[1] + b[3] + tolFrame) return layer;
        }
        continue;
      }
      const w = this.world(layer);
      const inv = mat4Invert(w);
      const lp = transformPoint(inv, [compPt[0], compPt[1], 0]);
      const b = this.layerBounds(layer); if (!b) continue;
      const padC = tolFrame / Math.max(0.001, this.disp);
      if (lp[0] >= b.x - padC && lp[0] <= b.x + b.w + padC && lp[1] >= b.y - padC && lp[1] <= b.y + b.h + padC) return layer;
    }
    return null;
  }
  getHandleHits(layer, fx, fy) {
    const out = [];
    const g = this.frameGeom(layer);
    if (g.kind === '2d') {
      const c = g.corners;
      const topMid = [(c[0][0] + c[1][0]) / 2, (c[0][1] + c[1][1]) / 2];
      let nx = topMid[0] - g.center[0], ny = topMid[1] - g.center[1]; const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
      const rh = [topMid[0] + nx * 26, topMid[1] + ny * 26];
      out.push({ type: 'rot', x: rh[0], y: rh[1] });
      out.push({ type: 'anchor', x: g.anchor[0], y: g.anchor[1] });
      for (let i = 0; i < 4; i++) out.push({ type: 'scale', corner: i, mask: [true, true], x: c[i][0], y: c[i][1] });
      for (let i = 0; i < 4; i++) {
        const a = c[i], b = c[(i + 1) % 4]; const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
        const mask = (i === 0 || i === 2) ? [false, true] : [true, false];
        out.push({ type: 'scale', corner: -1, mask, x: mx, y: my });
      }
    } else if (g.kind === '3d') {
      out.push({ type: 'anchor', x: g.center[0], y: g.center[1] });
    } else if (g.kind === 'gizmo' || g.kind === 'field') {
      out.push({ type: 'anchor', x: g.center[0], y: g.center[1], gizmo: true });
    }
    let best = null, bestD = 10;
    for (const h of out) { const d = Math.hypot(fx - h.x, fy - h.y); if (d <= bestD) { bestD = d; best = h; } }
    return best;
  }

  // ---------- 指针事件 ----------
  onHover(e) {
    if (this.drag) return;
    const app = this.app; if (!app.comp) return;
    const [fx, fy] = this.eventFrame(e);
    if (app.tool === 'pen') return;
    if (app.tool === 'path') {
      // 在钢笔编辑时更新切线预览
    }
    let cur = 'default';
    const primary = app.primaryLayer();
    if (e.altKey) cur = 'grab';
    else if (primary && app.showControls) {
      const h = this.getHandleHits(primary, fx, fy);
      if (h) cur = h.type === 'rot' ? 'alias' : (h.type === 'anchor' ? 'move' : 'nwse-resize');
      else {
        const kfHit = this.hitItems.find(it => it.kind !== 'pin' && Math.hypot(it.x - fx, it.y - fy) < 8);
        const pinHit = this.hitItems.find(it => it.kind === 'pin' && Math.hypot(it.x - fx, it.y - fy) < 10);
        if (kfHit) cur = 'pointer'; else if (pinHit) cur = 'move';
        else if (this.pathHits.some(ph => Math.hypot(ph.x - fx, ph.y - fy) < 8)) cur = 'pointer';
        else if (this.hitTestFrame(fx, fy)) cur = 'move';
      }
    } else if (this.hitTestFrame(fx, fy)) cur = 'move';
    if (this.pen && this.pen.layerId) cur = 'crosshair';
    this.dom.stageViewport.style.cursor = cur;
  }

  onPointerDown(e) {
    const app = this.app, comp = app.comp; if (!comp) return;
    const [fx, fy] = this.eventFrame(e);
    const [cx, cy] = this.frameToComp([fx, fy]);
    // 中键平移
    if (e.button === 1) {
      e.preventDefault();
      const view = app.view; const startPX = view.panX, startPY = view.panY, sx = e.clientX, sy = e.clientY;
      const mv = (ev) => { view.panX = startPX + ev.clientX - sx; view.panY = startPY + ev.clientY - sy; this.layout(); this.drawOverlay(); };
      const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); };
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
      return;
    }
    if (e.button !== 0) return;
    if (app.playing) app.pause();
    const primary = app.primaryLayer();

    // 钢笔工具
    if (app.tool === 'pen') { this._penDown(e, cx, cy, fx, fy); return; }

    // 路径编辑工具
    if (app.tool === 'path') {
      const ep = this.getEditablePath();
      if (ep) {
        const hit = this.pathHits.slice().reverse().find(h => Math.hypot(h.x - fx, h.y - fy) <= 9);
        if (hit) { this._startPathDrag(e, ep, hit, cx, cy); return; }
      }
    }

    // 运动路径关键帧 / 空间手柄
    if (app.showControls && primary) {
      const kfHit = this.hitItems.slice().reverse().find(it => (it.kind === 'motionKf' || it.kind === 'spatialout' || it.kind === 'spatialin') && Math.hypot(it.x - fx, it.y - fy) <= 9);
      if (kfHit) { this._startMotionKfDrag(e, primary, kfHit, cx, cy); return; }
      const pinHit = this.hitItems.slice().reverse().find(it => it.kind === 'pin' && it.layerId === primary.id && Math.hypot(it.x - fx, it.y - fy) <= 11);
      if (pinHit) { this._startPinDrag(e, primary, pinHit, cx, cy); return; }
      const h = this.getHandleHits(primary, fx, fy);
      if (h) {
        if (h.type === 'rot') { this._startRotateDrag(e, primary, cx, cy); return; }
        if (h.type === 'anchor') { this._startAnchorDrag(e, primary, cx, cy, h.gizmo); return; }
        if (h.type === 'scale') { this._startScaleDrag(e, primary, h, cx, cy); return; }
      }
    }
    // 图层命中
    const hit = this.hitTestFrame(fx, fy, { tol: 4 });
    if (hit) {
      const additive = e.shiftKey || e.ctrlKey || e.metaKey;
      if (additive) {
        app.select([hit.id], { toggle: true });
        return;
      }
      if (!app.sel.has(hit.id)) app.select([hit.id]);
      else if (app.primaryId !== hit.id) app.select([hit.id], { primary: hit.id, add: true });
      this._startMoveDrag(e, cx, cy, fx, fy);
      return;
    }
    // 空白：框选
    if (!e.shiftKey) app.clearKeySelection();
    this._startMarquee(e, fx, fy);
  }

  _track(e, onMove, onEnd) {
    const sx = e.clientX, sy = e.clientY;
    const mv = (ev) => { onMove(ev, ev.clientX - sx, ev.clientY - sy); };
    const up = (ev) => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); onEnd(ev, ev.clientX - sx, ev.clientY - sy); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  }

  _startMarquee(e, fx, fy) {
    const app = this.app;
    this.marquee = { x0: fx, y0: fy, x1: fx, y1: fy };
    this._track(e, (ev) => {
      const [x, y] = this.eventFrame(ev); this.marquee.x1 = x; this.marquee.y1 = y; this.drawOverlay();
    }, (ev, dx, dy) => {
      const m = this.marquee; this.marquee = null;
      if (Math.abs(m.x1 - m.x0) > 4 || Math.abs(m.y1 - m.y0) > 4) {
        const x0 = Math.min(m.x0, m.x1), x1 = Math.max(m.x0, m.x1), y0 = Math.min(m.y0, m.y1), y1 = Math.max(m.y0, m.y1);
        const ids = [];
        for (const layer of app.comp.layers) {
          if (layer.visible === false || layer.locked || layer.type === 'tone') continue;
          const g = this.frameGeom(layer);
          let bx0, by0, bx1, by1;
          if (g.kind === 'gizmo' || g.kind === 'field') { bx0 = g.center[0] - 14; bx1 = g.center[0] + 14; by0 = g.center[1] - 14; by1 = g.center[1] + 14; }
          else if (g.kind === '3d') { bx0 = g.box[0]; by0 = g.box[1]; bx1 = bx0 + g.box[2]; by1 = by0 + g.box[3]; }
          else if (g.kind === '2d') { bx0 = Math.min(...g.corners.map(p => p[0])); bx1 = Math.max(...g.corners.map(p => p[0])); by0 = Math.min(...g.corners.map(p => p[1])); by1 = Math.max(...g.corners.map(p => p[1])); }
          else continue;
          if (bx1 >= x0 && bx0 <= x1 && by1 >= y0 && by0 <= y1) ids.push(layer.id);
        }
        if (ids.length) app.select(ids, { add: ev.shiftKey });
      }
      this.drawOverlay();
    });
  }

  _startMoveDrag(e, cx, cy, fx, fy) {
    const app = this.app, comp = app.comp, t = app.time, env = this.env();
    const snap = [];
    for (const id of app.sel) {
      const layer = app.findLayer(id); if (!layer || layer.locked) continue;
      const pos = layer.transform.position;
      const startPos = app.evalProp(pos, layer);
      let parent = null, parentOrigin = null;
      if (layer.parentId) {
        parent = mat4Invert(app.host.parentMatrix(layer, comp, t, env));
        parentOrigin = transformPoint(parent, [0, 0, 0]);
      }
      snap.push({ layer, pos, startPos: startPos.slice(), parent, parentOrigin });
    }
    if (!snap.length) return;
    app.beginTx('移动图层');
    let moved = false;
    this._track(e, (ev, dxF, dyF) => {
      const [nfx, nfy] = this.eventFrame(ev);
      const ncx = nfx / this.disp, ncy = nfy / this.disp;
      let dx = ncx - cx, dy = ncy - cy;
      if (!moved && Math.hypot(dx, dy) < 0.3) return;
      moved = true;
      if (ev.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      for (const s of snap) {
        let ddx = dx, ddy = dy;
        if (s.parent) { const a = transformPoint(s.parent, [dx, dy, 0]); ddx = a[0] - s.parentOrigin[0]; ddy = a[1] - s.parentOrigin[1]; }
        app.writeProp(s.pos, s.layer, [s.startPos[0] + ddx, s.startPos[1] + ddy, s.startPos[2] || 0]);
      }
      app.liveUpdate();
    }, () => {
      if (moved) app.endTx(); else app.cancelTx();
    });
    void fx; void fy;
  }

  _startScaleDrag(e, layer, handle, cx, cy) {
    const app = this.app, comp = app.comp, t = app.time, env = this.env();
    const w = this.world(layer, t, env); const invW = mat4Invert(w);
    const anchor = app.evalProp(layer.transform.anchor, layer);
    const startScale = app.evalProp(layer.transform.scale, layer).slice();
    const lp0 = transformPoint(invW, [cx, cy, 0]);
    const denomX = lp0[0] - anchor[0], denomY = lp0[1] - anchor[1];
    app.beginTx('缩放图层');
    let moved = false;
    this._track(e, (ev) => {
      const [fx, fy] = this.eventFrame(ev); const ncx = fx / this.disp, ncy = fy / this.disp;
      const lp = transformPoint(invW, [ncx, ncy, 0]);
      let rx = 1, ry = 1;
      if (handle.mask[0] && Math.abs(denomX) > 0.5) rx = (lp[0] - anchor[0]) / denomX;
      if (handle.mask[1] && Math.abs(denomY) > 0.5) ry = (lp[1] - anchor[1]) / denomY;
      if (handle.mask[0] && handle.mask[1] && ev.shiftKey) { const r = Math.max(Math.abs(rx), Math.abs(ry)); rx = Math.sign(rx || 1) * r; ry = Math.sign(ry || 1) * r; }
      const ns = [startScale[0] * clamp(rx, -50, 50), startScale[1] * clamp(ry, -50, 50), startScale[2] ?? 100];
      if (ns[0] > -0.2 && ns[0] < 0.2) ns[0] = 0.2 * Math.sign(ns[0] || 1);
      if (ns[1] > -0.2 && ns[1] < 0.2) ns[1] = 0.2 * Math.sign(ns[1] || 1);
      moved = true;
      app.writeProp(layer.transform.scale, layer, [Math.round(ns[0] * 10) / 10, Math.round(ns[1] * 10) / 10, ns[2]]);
      app.liveUpdate();
    }, () => { if (moved) app.endTx(); else app.cancelTx(); });
  }

  _startRotateDrag(e, layer, cx, cy) {
    const app = this.app, comp = app.comp, t = app.time, env = this.env();
    const startRot = app.evalProp(layer.transform.rotation, layer);
    const a = app.evalProp(layer.transform.anchor, layer);
    const w = this.world(layer, t, env);
    const ac = transformPoint(w, [a[0], a[1], a[2] || 0]);
    const a0 = Math.atan2(cy - ac[1], cx - ac[0]);
    app.beginTx('旋转图层');
    let moved = false;
    this._track(e, (ev) => {
      const [fx, fy] = this.eventFrame(ev); const ncx = fx / this.disp, ncy = fy / this.disp;
      const ang = Math.atan2(ncy - ac[1], ncx - ac[0]);
      let delta = (ang - a0) / DEG;
      while (delta > 180) delta -= 360; while (delta < -180) delta += 360;
      let nr = startRot + delta;
      if (ev.shiftKey) nr = Math.round(nr / 15) * 15;
      moved = true;
      app.writeProp(layer.transform.rotation, layer, Math.round(nr * 100) / 100);
      app.liveUpdate();
    }, () => { if (moved) app.endTx(); else app.cancelTx(); });
  }

  _startAnchorDrag(e, layer, cx, cy, gizmo) {
    const app = this.app, comp = app.comp, t = app.time, env = this.env();
    const w = this.world(layer, t, env); const invW = mat4Invert(w);
    const anchor0 = app.evalProp(layer.transform.anchor, layer).slice();
    const pos0 = app.evalProp(layer.transform.position, layer).slice();
    const local0 = app.host.localMatrix(layer, comp, t, env);
    app.beginTx('移动锚点');
    let moved = false;
    this._track(e, (ev) => {
      const [fx, fy] = this.eventFrame(ev); const ncx = fx / this.disp, ncy = fy / this.disp;
      const Q = [ncx, ncy, anchor0[2] || 0];
      if (gizmo) {
        // 摄像机 / 灯光 / 空对象 / 场：直接把位置拖到指针处（保持锚点偏移）
        const parentPt = layer.parentId ? transformPoint(mat4Invert(app.host.parentMatrix(layer, comp, t, env)), [ncx, ncy, pos0[2] || 0]) : [ncx, ncy, pos0[2] || 0];
        app.writeProp(layer.transform.position, layer, [parentPt[0], parentPt[1], pos0[2] || 0]);
      } else {
        const aNew = transformPoint(invW, Q);
        const d = [aNew[0] - anchor0[0], aNew[1] - anchor0[1], aNew[2] - anchor0[2]];
        // pos' = pos + M * d（M 为本地矩阵线性部分，不含平移）
        const md = [
          local0[0] * d[0] + local0[4] * d[1] + local0[8] * d[2],
          local0[1] * d[0] + local0[5] * d[1] + local0[9] * d[2],
          local0[2] * d[0] + local0[6] * d[1] + local0[10] * d[2]
        ];
        app.writeProp(layer.transform.anchor, layer, [aNew[0], aNew[1], aNew[2]]);
        app.writeProp(layer.transform.position, layer, [pos0[0] + md[0], pos0[1] + md[1], (pos0[2] || 0) + md[2]]);
      }
      moved = true;
      app.liveUpdate();
    }, () => { if (moved) app.endTx(); else app.cancelTx(); });
  }

  _findKf(prop, t) { const i = findKeyframeIndex(prop, t); return i >= 0 ? prop.keyframes[i] : null; }

  _startMotionKfDrag(e, layer, hit, cx, cy) {
    const app = this.app, comp = app.comp;
    const prop = layer.transform.position;
    const startT = layer.startTime || 0;
    const kt = hit.t;
    app.beginTx(hit.kind === 'motionKf' ? '移动运动路径关键帧' : '调整空间手柄');
    let moved = false;
    this._track(e, (ev) => {
      const [fx, fy] = this.eventFrame(ev); const ncx = fx / this.disp, ncy = fy / this.disp;
      const kf = this._findKf(prop, kt); if (!kf) return;
      if (hit.kind === 'motionKf') {
        const pInv = layer.parentId ? mat4Invert(app.host.parentMatrix(layer, comp, startT + kt, this.env())) : null;
        const pp = pInv ? transformPoint(pInv, [ncx, ncy, 0]) : [ncx, ncy];
        kf.value = [pp[0], pp[1], kf.value[2] || 0];
      } else {
        const pInv = layer.parentId ? mat4Invert(app.host.parentMatrix(layer, comp, startT + kt, this.env())) : null;
        const pp = pInv ? transformPoint(pInv, [ncx, ncy, 0]) : [ncx, ncy];
        const v = kf.value;
        const off = [pp[0] - v[0], pp[1] - v[1], (pp[2] || 0) - (v[2] || 0)];
        if (hit.kind === 'spatialout') { kf.spatialOut = { type: 'bezier', offset: off }; }
        else { kf.spatialIn = { type: 'bezier', offset: off }; }
      }
      moved = true;
      app.liveUpdate();
    }, () => { if (moved) app.endTx(); else app.cancelTx(); });
  }

  _startPinDrag(e, layer, hit, cx, cy) {
    const app = this.app, comp = app.comp, t = app.time, env = this.env();
    const cfg = this._pinsConfig(layer); if (!cfg) return;
    const pin = cfg.pins.find(p => p.id === hit.pinId); if (!pin) return;
    const invW = mat4Invert(this.world(layer, t, env));
    app.beginTx('移动图钉');
    let moved = false;
    this._track(e, (ev) => {
      const [fx, fy] = this.eventFrame(ev); const ncx = fx / this.disp, ncy = fy / this.disp;
      const lp = transformPoint(invW, [ncx, ncy, 0]);
      app.writeProp(pin.position, layer, [lp[0], lp[1]]);
      moved = true;
      app.liveUpdate();
    }, () => { if (moved) app.endTx(); else app.cancelTx(); });
  }

  _startPathDrag(e, ep, hit, cx, cy) {
    const app = this.app, comp = app.comp, t = app.time, env = this.env();
    const w = this.world(ep.layer, t, env), invW = mat4Invert(w);
    const base = this._evalContour(ep.prop, ep.layer);
    const v0 = base.vertices[hit.idx]; if (!v0) return;
    this.selectedVertex = { propId: ep.prop.id, idx: hit.idx };
    app.beginTx(hit.kind === 'vert' ? '移动路径节点' : '调整路径切线');
    let moved = false;
    this._track(e, (ev) => {
      const [fx, fy] = this.eventFrame(ev); const ncx = fx / this.disp, ncy = fy / this.disp;
      const lp = transformPoint(invW, [ncx, ncy, 0]);
      const c = cloneValue('path', base);
      const v = c.vertices[hit.idx];
      if (hit.kind === 'vert') {
        const dx = lp[0] - v0.v[0], dy = lp[1] - v0.v[1];
        v.v = [lp[0], lp[1]];
        // 切线随节点移动
        v.in = [v0.in[0], v0.in[1]]; v.out = [v0.out[0], v0.out[1]];
        void dx; void dy;
      } else if (hit.kind === 'in') {
        v.in = [lp[0] - v.v[0], lp[1] - v.v[1]];
        if (ev.altKey) v.out = [-v.in[0], -v.in[1]];
      } else {
        v.out = [lp[0] - v.v[0], lp[1] - v.v[1]];
        if (ev.altKey) v.in = [-v.out[0], -v.out[1]];
      }
      app.writeProp(ep.prop, ep.layer, c);
      moved = true;
      app.liveUpdate();
    }, () => { if (moved) app.endTx(); else app.cancelTx(); });
    this.drawOverlay();
  }

  deleteSelectedVertex() {
    const app = this.app;
    if (!this.selectedVertex || app.tool !== 'path') return false;
    const ep = this.getEditablePath(); if (!ep || ep.prop.id !== this.selectedVertex.propId) return false;
    const c = this._evalContour(ep.prop, ep.layer);
    if (c.vertices.length <= 2) return false;
    c.vertices.splice(this.selectedVertex.idx, 1);
    app.mutate('删除路径节点', () => { app.writeProp(ep.prop, ep.layer, c); });
    this.selectedVertex = null;
    return true;
  }

  onDblClick(e) {
    const app = this.app, comp = app.comp; if (!comp) return;
    const [fx, fy] = this.eventFrame(e);
    if (app.tool === 'path') {
      const ep = this.getEditablePath(); if (!ep) return;
      const layer = ep.layer; const w = this.world(layer); const P = (pt) => this.compToFrame(transformPoint(w, [pt[0], pt[1], 0]));
      const c = this._evalContour(ep.prop, layer);
      const vs = c.vertices; let best = null;
      const nSeg = c.closed ? vs.length : vs.length - 1;
      for (let i = 0; i < nSeg; i++) {
        const a = vs[i], b = vs[(i + 1) % vs.length];
        const p0 = a.v, p1 = [a.v[0] + (a.out ? a.out[0] : 0), a.v[1] + (a.out ? a.out[1] : 0)];
        const p2 = [b.v[0] + (b.in ? b.in[0] : 0), b.v[1] + (b.in ? b.in[1] : 0)], p3 = b.v;
        for (let k = 1; k < 12; k++) {
          const u = k / 12, mu = 1 - u;
          const pt = [mu * mu * mu * p0[0] + 3 * mu * mu * u * p1[0] + 3 * mu * u * u * p2[0] + u * u * u * p3[0], mu * mu * mu * p0[1] + 3 * mu * mu * u * p1[1] + 3 * mu * u * u * p2[1] + u * u * u * p3[1]];
          const f = P(pt); const d = Math.hypot(f[0] - fx, f[1] - fy);
          if (d < 10 && (!best || d < best.d)) best = { d, i, u, pt };
        }
      }
      if (best) {
        // de Casteljau 精确二分
        const i = best.i, j = (i + 1) % vs.length;
        const A = vs[i], B = vs[j];
        const P0 = A.v, P1 = [A.v[0] + (A.out ? A.out[0] : 0), A.v[1] + (A.out ? A.out[1] : 0)];
        const P2 = [B.v[0] + (B.in ? B.in[0] : 0), B.v[1] + (B.in ? B.in[1] : 0)], P3 = B.v;
        const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const Q0 = mid(P0, P1), Q1 = mid(P1, P2), Q2 = mid(P2, P3);
        const R0 = mid(Q0, Q1), R1 = mid(Q1, Q2), S = mid(R0, R1);
        A.out = [Q0[0] - P0[0], Q0[1] - P0[1]];
        B.in = [Q2[0] - P3[0], Q2[1] - P3[1]];
        const nv = { v: S, in: [R0[0] - S[0], R0[1] - S[1]], out: [R1[0] - S[0], R1[1] - S[1]] };
        vs.splice(i + 1, 0, nv);
        app.mutate('添加路径节点', () => { app.writeProp(ep.prop, ep.layer, c); });
        this.selectedVertex = { propId: ep.prop.id, idx: i + 1 };
        this.drawOverlay();
        return;
      }
      return;
    }
    // 选择工具：双击相机进入该摄像机视角 / 双击文字聚焦内容输入
    const hit = this.hitTestFrame(fx, fy, { tol: 4 });
    if (hit && hit.type === 'camera') {
      app.mutate('切换当前摄像机', () => { app.comp.activeCameraId = hit.id; });
      app.toast('当前摄像机已切换为「' + hit.name + '」');
    } else if (hit && hit.type === 'text') {
      app.select([hit.id]);
      setTimeout(() => { const ta = document.querySelector('#rpContent textarea'); if (ta) { ta.focus(); ta.select && ta.select(); } }, 60);
    }
  }

  // ----- 钢笔 -----
  _penDown(e, cx, cy, fx, fy) {
    const app = this.app, comp = app.comp;
    if (this._penCooldown && performance.now() < this._penCooldown) return;
    if (!this.pen || !this.pen.layerId) {
      // 新建路径图层
      app.beginTx('钢笔路径');
      const item = createShapeItem(app.project, 'path');
      item.name = '钢笔路径';
      item.path.value = { closed: false, vertices: [] };
      const layer = addLayer(app.project, comp, 'shape', { name: '路径', shapeItems: [item] });
      layer.shape.style.fill.color.value = [0.94, 0.68, 0.36, 1];
      layer.transform.anchor.value = [0, 0, 0];
      layer.transform.position.value = [cx, cy, 0];
      app.pathTarget = { kind: 'item', id: item.id, layerId: layer.id };
      app.host.invalidate();
      this.pen = { layerId: layer.id, itemId: item.id, vertIndex: -1, dragging: false, preview: null };
      app.sel = new Set([layer.id]); app.primaryId = layer.id;
      app._refreshCompList(); app._refreshStats();
      app.ui.props.refresh(); app.ui.timeline.refresh(); app.ui.curve.refresh(); app._updateStatusSel();
    }
    const pen = this.pen;
    const layer = app.findLayer(pen.layerId); const item = layer && layer.shape.items.find(i => i.id === pen.itemId); if (!item) return;
    const w = this.world(layer); const invW = mat4Invert(w);
    const contour = this._evalContour(item.path, layer);
    const vs = contour.vertices;
    // 点击首节点闭合
    if (vs.length >= 2) {
      const firstF = this.compToFrame(transformPoint(w, [vs[0].v[0], vs[0].v[1], 0]));
      if (Math.hypot(firstF[0] - fx, firstF[1] - fy) <= 10) {
        contour.closed = true;
        app.writeProp(item.path, layer, contour);
        this._finishPenInternal(true);
        return;
      }
    }
    const lp = transformPoint(invW, [cx, cy, 0]);
    vs.push({ v: [lp[0], lp[1]], in: [0, 0], out: [0, 0] });
    pen.vertIndex = vs.length - 1; pen.dragging = true;
    app.writeProp(item.path, layer, contour);
    app.liveUpdate();
    const idx = pen.vertIndex;
    this._track(e, (ev) => {
      if (!pen.dragging) return;
      const [nfx, nfy] = this.eventFrame(ev);
      if (Math.hypot(nfx - fx, nfy - fy) < 3) return;
      const nc = this.frameToComp([nfx, nfy]); const nlp = transformPoint(invW, [nc[0], nc[1], 0]);
      const c2 = this._evalContour(item.path, layer);
      const v = c2.vertices[idx]; if (!v) return;
      const off = [nlp[0] - v.v[0], nlp[1] - v.v[1]];
      v.out = off; v.in = [-off[0], -off[1]];
      app.writeProp(item.path, layer, c2);
      app.liveUpdate();
    }, (ev, dx, dy) => {
      pen.dragging = false;
      if (pen.layerId) app.endTx();
    });
  }
  _finishPenInternal(ok) {
    const app = this.app;
    if (this.pen && this.pen.layerId) {
      const layer = app.findLayer(this.pen.layerId);
      const item = layer && layer.shape.items.find(i => i.id === this.pen.itemId);
      if (item) {
        const c = this._evalContour(item.path, layer);
        if (c.vertices.length < 2) {
          // 节点太少：放弃此图层
          app.cancelTx();
          this.pen = null; this._penCooldown = performance.now() + 200;
          app.setTool('select');
          return;
        }
        app.writeProp(item.path, layer, c);
      }
      this.pen = null; this._penCooldown = performance.now() + 200;
      if (app.history.tx) app.endTx();
      app.setTool('path');
      this.selectedVertex = null;
      app.toast(ok ? '路径已完成，可继续用路径工具编辑节点' : '路径已完成', 'ok');
    }
  }
  finishPen() { if (this.pen && this.pen.layerId) this._finishPenInternal(true); }
  cancelPen() {
    const app = this.app;
    if (this.pen && this.pen.layerId) {
      this.pen = null;
      if (app.history.tx) app.cancelTx(); else app.afterHistory();
      app.setTool('select');
    }
  }
}